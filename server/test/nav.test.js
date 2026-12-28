const path = require("node:path");
const { pathToFileURL } = require("node:url");
const test = require("node:test");
const assert = require("node:assert/strict");
const { CELL, buildGrid, labelAreas } = require("../services/map/navGrid");
const { polygonsOverlap, shapePoints } = require("../services/map/geometry");
const validateMap = require("../services/map/validateMap");

const rect = (x1, y1, x2, y2, rotation = 0) => ({ type: "rect", x: (x1 + x2) / 2, y: (y1 + y2) / 2, w: x2 - x1, h: y2 - y1, rotation });
const line = (thickness, ...points) => ({ type: "polyline", points, thickness });
const corridor = (id, shape) => ({ id, kind: "corridor", shape });
const wall = (id, ...points) => ({ id, kind: "wall", shape: line(2, ...points) });
const place = (id, shape, placeType = "stall", edge = 2) => ({
  id, kind: "place", placeType, label: id, shape, stallId: null,
  entrance: ["entry", "exit"].includes(placeType) ? null : { edge, offset: 0.5 },
});
const hall = (...extra) => ({
  width: 1000, height: 500, metersPerUnit: 0.1, nav: { cellSize: 5, clearance: 4, movement: 4 },
  features: [
    corridor("main", rect(0, 200, 1000, 300)),
    place("In", rect(0, 230, 40, 270), "entry"),
    place("Out", rect(960, 230, 1000, 270), "exit"),
    place("Tea", rect(200, 100, 260, 190)),
    ...extra,
  ],
});
const codes = (list) => list.map(({ code }) => code);

test("a good map has no errors or warnings", () => {
  const { errors, warnings, grid } = validateMap(hall());
  assert.deepEqual([errors, warnings], [[], []]);
  assert.deepEqual([grid.cols, grid.rows, grid.access.length], [200, 100, 3]);
  const tea = grid.access.find(({ featureId }) => featureId === "Tea");
  assert.deepEqual(tea.point, [230, 190]);
  assert.equal(grid.cells[tea.cell], CELL.WALKABLE);
});

test("walls never leak, at any angle or position", () => {
  for (const [a, b] of [[[500, 190], [500, 310]], [[480, 190], [530, 310]], [[400, 199], [600, 301]], [[502.5, 190], [502.5, 310]]]) {
    const { errors } = validateMap(hall(wall("w", a, b)));
    assert.deepEqual(errors.map((e) => [e.code, e.featureId]), [["UNREACHABLE", "Out"]], `${a}-${b}`);
  }
  assert.deepEqual(validateMap(hall(wall("w", [500, 190], [500, 280]))).errors, [], "a gap leaves a way through");
});

test("solid places, obstacles and restricted areas are not walkable and keep their distance", () => {
  const grid = buildGrid(hall({ id: "r", kind: "restricted", shape: rect(500, 240, 540, 260) }, { id: "o", kind: "obstacle", shape: rect(600, 240, 640, 260, 30) }));
  const at = (x, y) => grid.cells[Math.floor(y / 5) * grid.cols + Math.floor(x / 5)];
  assert.equal(at(520, 250), CELL.RESTRICTED);
  assert.equal(at(620, 250), CELL.OBSTACLE);
  assert.equal(at(230, 150), CELL.PLACE);
  assert.equal(at(20, 250), CELL.GATE);
  assert.equal(at(520, 238), CELL.CLEARANCE);
  assert.equal(at(520, 225), CELL.WALKABLE);
  assert.equal(at(520, 100), CELL.OUTSIDE);
});

test("entrance problems are explained", () => {
  const check = (...extra) => validateMap(hall(...extra)).errors.map((e) => [e.code, e.featureId]);
  assert.deepEqual(check(place("Away", rect(400, 100, 460, 190), "stall", 0)), [["NOT_CONNECTED", "Away"]]);
  assert.deepEqual(check({ ...place("None", rect(400, 100, 460, 190)), entrance: null }), [["NO_ENTRANCE", "None"]]);
  assert.deepEqual(check(place("Shut", rect(400, 100, 460, 180)), wall("w", [380, 190], [480, 190])), [["NOT_CONNECTED", "Shut"]]);
});

test("other publishing rules", () => {
  assert.deepEqual(codes(validateMap({ ...hall(), features: [] }).errors), ["NO_CORRIDOR", "NO_ENTRY", "NO_PLACES"]);
  assert.deepEqual(codes(validateMap(hall(place("tea ", rect(300, 100, 360, 190)))).errors), ["DUPLICATE_NAME"]);
  assert.deepEqual(codes(validateMap(hall(place("Big", rect(230, 100, 300, 190)))).errors), ["OVERLAP"]);
  assert.ok(codes(validateMap(hall(place("Off", rect(970, 100, 1030, 190)))).errors).includes("OUTSIDE_MAP"));
  const bowtie = { type: "polygon", points: [[400, 100], [480, 190], [480, 100], [400, 185]] };
  assert.ok(codes(validateMap(hall(place("Bow", bowtie))).errors).includes("CROSSES_ITSELF"));
});

test("warnings do not block", () => {
  const map = hall(corridor("island", rect(400, 400, 500, 450)), corridor("thin", line(6, [700, 200], [700, 100])), place("Mid", rect(600, 290, 660, 350), "stall", 0));
  map.metersPerUnit = null;
  map.features = map.features.filter(({ id }) => id !== "Out");
  const { errors, warnings } = validateMap(map);
  assert.deepEqual(errors, []);
  assert.deepEqual(new Set(codes(warnings)), new Set(["DISCONNECTED", "NARROW", "COVERS_CORRIDOR", "NO_EXIT", "NO_SCALE"]));
  assert.equal(warnings.find(({ code }) => code === "DISCONNECTED").featureId, "island");
});

test("areas are counted correctly", () => {
  const { sizes } = labelAreas({ cols: 3, rows: 3, cells: Uint8Array.from([1, 0, 1, 0, 1, 0, 1, 0, 1]) });
  assert.deepEqual(sizes.slice(1), [1, 1, 1, 1, 1]);
});

test("the editor and the server agree on overlaps", async () => {
  const client = await import(pathToFileURL(path.join(__dirname, "../../client/src/features/map/shared/geometry.js")).href);
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const size = () => 10 + Math.round(random() * 6) * 5;
  let overlapping = 0;
  for (let i = 0; i < 2000; i += 1) {
    const make = () => ({ type: "rect", x: Math.round(random() * 16) * 5, y: Math.round(random() * 16) * 5, w: size(), h: size(), rotation: random() < 0.5 ? 0 : Math.round(random() * 24) * 15 });
    const [a, b] = [make(), make()];
    const answer = polygonsOverlap(shapePoints(a), shapePoints(b));
    overlapping += answer;
    assert.equal(client.polygonsOverlap(client.shapePoints(a), client.shapePoints(b)), answer, JSON.stringify([a, b]));
  }
  assert.ok(overlapping > 300 && overlapping < 1700);
});

test("a large map is checked quickly", () => {
  const stalls = Array.from({ length: 400 }, (_, i) => {
    const x = 20 + (i % 40) * 24;
    const row = Math.floor(i / 40);
    return place(`S${i}`, rect(x, 20 + row * 95, x + 20, 50 + row * 95));
  });
  const lanes = Array.from({ length: 10 }, (_, i) => corridor(`c${i}`, rect(0, 58 + i * 95, 1000, 90 + i * 95)));
  const map = {
    width: 1000, height: 1000, metersPerUnit: 0.1, nav: { cellSize: 2.5, clearance: 4, movement: 4 },
    features: [...lanes, corridor("side", rect(985, 50, 1000, 950)), place("In", rect(0, 60, 15, 85), "entry"), ...stalls],
  };
  const started = performance.now();
  const { errors, grid } = validateMap(map);
  const elapsed = performance.now() - started;
  assert.deepEqual(errors, []);
  assert.equal(grid.cells.length, 160000);
  assert.ok(elapsed < 5000, `${elapsed} ms`);
  console.log(`400 stalls on a 400x400 grid: ${Math.round(elapsed)} ms`);
});

test("grass and water close the walkway under them, and a later path crosses them", () => {
  const { CELL, buildGrid } = require("../services/map/navGrid");
  const rect = (x, y, w, h) => ({ type: "rect", x, y, w, h, rotation: 0 });
  const features = [
    { id: "way", kind: "corridor", shape: rect(100, 100, 200, 200) },
    { id: "lawn", kind: "ground", surface: "grass", shape: rect(100, 100, 100, 100) },
  ];
  const at = (list, x, y) => {
    const grid = buildGrid({ width: 200, height: 200, features: list, nav: {} });
    return grid.cells[Math.floor(y / grid.cellSize) * grid.cols + Math.floor(x / grid.cellSize)];
  };
  assert.equal(at(features, 20, 20), CELL.WALKABLE);
  assert.equal(at(features, 102, 102), CELL.OUTSIDE);
  const path = { id: "path", kind: "corridor", shape: { type: "polyline", points: [[100, 0], [100, 200]], thickness: 20 } };
  assert.equal(at([...features, path], 102, 102), CELL.WALKABLE);
});
