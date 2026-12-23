import { fitView, panBy, resizeView, zoomAt } from "./viewport";

const canvas = { width: 800, height: 600 };
const mapPointAt = (view, point) => ({ x: view.x + point.x / view.scale, y: view.y + point.y / view.scale });

test.each([
  ["wide", { width: 1000, height: 562.5 }],
  ["tall", { width: 500, height: 1000 }],
  ["square", { width: 1000, height: 1000 }],
])("fits a %s map inside the canvas and centres it", (_name, map) => {
  const view = fitView(map, canvas);
  expect(map.width * view.scale).toBeLessThanOrEqual(canvas.width);
  expect(map.height * view.scale).toBeLessThanOrEqual(canvas.height);
  const centre = mapPointAt(view, { x: 400, y: 300 });
  expect(centre.x).toBeCloseTo(map.width / 2);
  expect(centre.y).toBeCloseTo(map.height / 2);
});

test("zooming keeps the point under the cursor still", () => {
  const map = { width: 1000, height: 562.5 };
  const view = fitView(map, canvas);
  const cursor = { x: 300, y: 260 };
  const before = mapPointAt(view, cursor);
  const after = mapPointAt(zoomAt(view, 2, cursor, map, canvas), cursor);
  expect(after.x).toBeCloseTo(before.x);
  expect(after.y).toBeCloseTo(before.y);
});

test("resizing the window keeps the centre", () => {
  const view = zoomAt(fitView({ width: 1000, height: 500 }, canvas), 3, { x: 200, y: 250 }, { width: 1000, height: 500 }, canvas);
  const after = resizeView(view, canvas, { width: 400, height: 300 });
  expect(after.scale).toBeCloseTo(view.scale / 2);
  expect(mapPointAt(after, { x: 200, y: 150 }).x).toBeCloseTo(mapPointAt(view, { x: 400, y: 300 }).x);
});

test("zoom has limits and the map cannot be dragged out of sight", () => {
  const map = { width: 1000, height: 1000 };
  const view = fitView(map, canvas);
  const centre = { x: 400, y: 300 };
  expect(zoomAt(view, 1e6, centre, map, canvas).scale).toBeCloseTo(view.scale * 20);
  expect(zoomAt(view, 1e-6, centre, map, canvas).scale).toBeCloseTo(view.scale * 0.5);
  const middle = mapPointAt(panBy(view, -1e6, 1e6, map, canvas), centre);
  expect(middle.x).toBeCloseTo(1000);
  expect(middle.y).toBeCloseTo(0);
});
