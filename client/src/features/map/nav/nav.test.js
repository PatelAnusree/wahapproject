import { findPath } from "./astar";
import { CELL, decodeNav } from "./grid";
import { buildInstructions, formatDistance, formatTime } from "./instructions";
import { buildRoute } from "./route";

const gridFrom = (rows, movement = 4) => ({
  cols: rows[0].length,
  rows: rows.length,
  cellSize: 10,
  movement,
  cells: Uint8Array.from(rows.join("").split("").map((c) => (c === "." ? CELL.WALKABLE : CELL.OBSTACLE))),
  access: [],
});

/** Slow but simple shortest length, for comparison. */
const referenceLength = (grid, start, goal) => {
  const { cols, rows, cells, movement } = grid;
  const free = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows && cells[r * cols + c] === CELL.WALKABLE;
  const best = new Float64Array(cells.length).fill(Infinity);
  best[start] = 0;
  for (let changed = true; changed; ) {
    changed = false;
    for (let cell = 0; cell < cells.length; cell += 1) {
      if (best[cell] === Infinity) continue;
      const [c, r] = [cell % cols, Math.floor(cell / cols)];
      for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) {
        const diagonal = dx && dy;
        if ((!dx && !dy) || (diagonal && movement === 4) || !free(c + dx, r + dy)) continue;
        if (diagonal && !(free(c + dx, r) && free(c, r + dy))) continue;
        const total = best[cell] + (diagonal ? Math.SQRT2 : 1);
        if (total < best[(r + dy) * cols + c + dx] - 1e-9) {
          best[(r + dy) * cols + c + dx] = total;
          changed = true;
        }
      }
    }
  }
  return best[goal];
};

test.each([4, 8])("finds the shortest legal path on random grids (%i-way)", (movement) => {
  let seed = 3;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let unreachable = 0;
  for (let n = 0; n < 300; n += 1) {
    const [w, h] = [4 + Math.floor(random() * 12), 4 + Math.floor(random() * 12)];
    const grid = gridFrom(Array.from({ length: h }, () => Array.from({ length: w }, () => (random() < 0.3 ? "#" : ".")).join("")), movement);
    const [start, goal] = [Math.floor(random() * w * h), Math.floor(random() * w * h)];
    grid.cells[start] = grid.cells[goal] = CELL.WALKABLE;
    const path = findPath(grid, start, goal);
    const expected = referenceLength(grid, start, goal);
    if (!path) {
      unreachable += 1;
      expect(expected).toBe(Infinity);
      continue;
    }
    let length = 0;
    path.forEach((cell, i) => {
      expect(grid.cells[cell]).toBe(CELL.WALKABLE);
      if (!i) return;
      const [dx, dy] = [(cell % w) - (path[i - 1] % w), Math.floor(cell / w) - Math.floor(path[i - 1] / w)];
      expect(Math.max(Math.abs(dx), Math.abs(dy))).toBe(1);
      if (dx && dy) {
        expect(movement).toBe(8);
        expect(grid.cells[cell - dx]).toBe(CELL.WALKABLE);
        expect(grid.cells[cell - dy * w]).toBe(CELL.WALKABLE);
      }
      length += Math.hypot(dx, dy);
    });
    expect([path[0], path[path.length - 1]]).toEqual([start, goal]);
    expect(length).toBeCloseTo(expected, 6);
  }
  expect(unreachable).toBeGreaterThan(10);
});

test("prefers the route with fewest turns, and handles edge cases", () => {
  const open = gridFrom([".....", ".....", "....."]);
  const path = findPath(open, 0, 14);
  const turns = path.slice(2).filter((cell, i) => cell - path[i + 1] !== path[i + 1] - path[i]).length;
  expect(turns).toBe(1);
  expect(findPath(open, 4, 4)).toEqual([4]);
  expect(findPath(gridFrom([".#."]), 0, 2)).toBeNull();
  expect(findPath(open, 0, 99)).toBeNull();
  expect(findPath(gridFrom([".#"]), 0, 1)).toBeNull();
});

const hall = () => ({
  ...gridFrom(["..........", "..........", "########..", "########..", ".........."]),
  access: [
    { featureId: "a", cell: 1, point: [13, -3] },
    { featureId: "b", cell: 41, point: [17, 53] },
    { featureId: "c", cell: 5, point: [55, -3] },
  ],
});

test("routes run door to door with straight lines and real distances", () => {
  const route = buildRoute(hall(), "a", "b", 0.5);
  expect(route.found).toBe(true);
  expect(route.points[0]).toEqual([13, -3]);
  expect(route.points[route.points.length - 1]).toEqual([17, 53]);
  route.points.slice(1).forEach(([x, y], i) => {
    expect(x === route.points[i][0] || y === route.points[i][1]).toBe(true);
  });
  const length = route.points.slice(1).reduce((s, [x, y], i) => s + Math.hypot(x - route.points[i][0], y - route.points[i][1]), 0);
  expect(route.length).toBeCloseTo(length);
  expect(route.meters).toBeCloseTo(length / 2);
  expect(route.seconds).toBeCloseTo(length / 2 / 1.2);
  expect(buildRoute(hall(), "a", "b", null)).toMatchObject({ meters: null, seconds: null });
});

test("problems are named instead of drawing a wrong line", () => {
  const blocked = { ...hall(), cells: hall().cells.map((c, i) => (i >= 20 && i < 40 ? CELL.OBSTACLE : c)) };
  expect(buildRoute(blocked, "a", "b", 1)).toEqual({ found: false, reason: "unreachable" });
  expect(buildRoute(hall(), "a", "zzz", 1).reason).toBe("no-access");
  expect(buildRoute(hall(), "a", "a", 1).reason).toBe("same");
});

test("directions use the right side and nearby landmarks", () => {
  const points = [[0, 0], [0, 10], [100, 10], [100, 200], [90, 200]];
  const steps = buildInstructions(points, { fromName: "Tea", toName: "Books", landmarks: [{ name: "Stage", point: [110, 0] }, { name: "Tea", point: [100, 10] }] });
  expect(steps.map((s) => s.text)).toEqual(["Leave Tea and turn left", "Turn right near Stage", "Books is on your right"]);
  expect(steps.map((s) => s.length)).toEqual([110, 200, 0]);
  expect(buildInstructions([[0, 0], [100, 0]], { fromName: "In", toName: "Out" }).map((s) => s.text)).toEqual(["Start at In and walk straight", "Arrive at Out"]);
});

test("distances, times and incomplete data", () => {
  expect([formatDistance(0.2), formatDistance(7.4), formatDistance(43), formatDistance(1520)]).toEqual(["1 m", "7 m", "45 m", "1.5 km"]);
  expect([formatTime(20), formatTime(130)]).toEqual(["less than 1 min", "about 2 min"]);
  expect(decodeNav({ cols: 2, rows: 1, cells: btoa("\x01\x06") }).cells).toEqual(Uint8Array.from([1, 6]));
  expect(() => decodeNav({ cols: 3, rows: 1, cells: btoa("\x01") })).toThrow(/incomplete/);
});
