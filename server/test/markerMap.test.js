const test = require("node:test");
const assert = require("node:assert/strict");
const { buildMarkerMap } = require("../services/map/markerMap");
const { cleanFeatures } = require("../services/map/draftGeometry");
const validateMap = require("../services/map/validateMap");

const marker = (name, type, x, y) => ({ _id: `id-${name.replace(/ /g, "")}`, name, type, x, y });
const old = [
  marker("Main Entry", "entry", 37.5, 62.5), marker("Squid Game", "game", 12.5, 62.5), marker("Main Stage", "stage", 62.5, 12.5),
  marker("Burger Stall", "food", 87.5, 37.5), marker("Restroom", "restroom", 37.5, 87.5),
];

test("every old marker becomes a place that can be reached from the entry", () => {
  const { geometry, nav } = buildMarkerMap(old);
  const { errors } = validateMap(geometry);
  assert.deepEqual(errors, []);
  assert.equal(nav.access.length, old.length);
  assert.equal(nav.cells.length, nav.cols * nav.rows);
  assert.doesNotThrow(() => cleanFeatures(geometry.features));
  assert.deepEqual(geometry.features.filter(({ kind }) => kind === "place").map(({ stallId }) => stallId).sort(), old.map(({ _id }) => _id).sort());
});

test("up to four places share a block without touching", () => {
  for (const count of [2, 3, 4]) {
    const crowd = Array.from({ length: count }, (_, i) => marker(`S${i}`, i ? "stall" : "entry", i, 100));
    assert.deepEqual(validateMap(buildMarkerMap([...crowd, marker("Far", "food", 100, 0)]).geometry).errors, [], String(count));
  }
});

test("markers that do not fit are left to the older map", () => {
  assert.equal(buildMarkerMap([]), null);
  assert.equal(buildMarkerMap(Array.from({ length: 5 }, (_, i) => marker(`S${i}`, "stall", 10, 10))), null);
});
