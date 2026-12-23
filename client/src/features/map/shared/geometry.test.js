import {
  crossesItself, entranceOf, isInsideMap, labelBox, polygonsOverlap, rectBetween, resizeRect, rotateShape, rotationTowards, shapePoints,
} from "./geometry";

const rect = (x, y, w, h, rotation = 0) => ({ type: "rect", x, y, w, h, rotation });
const overlap = (a, b) => {
  const result = polygonsOverlap(shapePoints(a), shapePoints(b));
  expect(polygonsOverlap(shapePoints(b), shapePoints(a))).toBe(result);
  return result;
};

test.each([
  ["identical", rect(50, 50, 20, 20), rect(50, 50, 20, 20), true],
  ["half shifted along shared edges", rect(5, 5, 10, 10), rect(10, 5, 10, 10), true],
  ["one inside the other", rect(50, 50, 40, 40), rect(50, 50, 10, 10), true],
  ["a cross with no corner inside", rect(50, 50, 60, 10), rect(50, 50, 10, 60), true],
  ["a sliver", rect(5, 5, 10, 10), rect(14.9, 5, 10, 10), true],
  ["rotated into each other", rect(50, 50, 20, 20, 45), rect(62, 50, 10, 10), true],
  ["sharing an edge", rect(5, 5, 10, 10), rect(15, 5, 10, 10), false],
  ["sharing a corner", rect(5, 5, 10, 10), rect(15, 15, 10, 10), false],
  ["rotated corner near but clear", rect(50, 50, 20, 20, 45), rect(63, 63, 10, 10), false],
  ["apart", rect(5, 5, 10, 10), rect(50, 50, 10, 10), false],
])("overlap: %s", (_name, a, b, expected) => expect(overlap(a, b)).toBe(expected));

test("a stall inside the notch of an L-shaped stall does not overlap", () => {
  const ell = { type: "polygon", points: [[0, 0], [30, 0], [30, 10], [10, 10], [10, 30], [0, 30]] };
  expect(overlap(ell, rect(20, 20, 20, 20))).toBe(false);
  expect(overlap(ell, rect(19, 20, 20, 20))).toBe(true);
});

test("overlap agrees with area sampling on random rotated rectangles", () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const contains = (r, x, y) => {
    const angle = (-r.rotation * Math.PI) / 180;
    const [dx, dy] = [x - r.x, y - r.y];
    return (
      Math.abs(dx * Math.cos(angle) - dy * Math.sin(angle)) < r.w / 2 - 0.5 &&
      Math.abs(dx * Math.sin(angle) + dy * Math.cos(angle)) < r.h / 2 - 0.5
    );
  };
  let overlapping = 0;
  for (let n = 0; n < 300; n += 1) {
    const make = () => rect(30 + random() * 40, 30 + random() * 40, 10 + random() * 30, 10 + random() * 30, random() * 360);
    const [a, b] = [make(), make()];
    let shared = false;
    for (let x = 0; x <= 100 && !shared; x += 1) for (let y = 0; y <= 100 && !shared; y += 1) shared = contains(a, x, y) && contains(b, x, y);
    if (shared) {
      overlapping += 1;
      expect(overlap(a, b)).toBe(true);
    }
  }
  expect(overlapping).toBeGreaterThan(50);
});

test("resizing keeps the opposite corner still, even when rotated", () => {
  const before = rect(100, 100, 40, 20, 30);
  const after = resizeRect(before, 1, 1, [160, 150]);
  expect(shapePoints(after)[0][0]).toBeCloseTo(shapePoints(before)[0][0], 1);
  expect(shapePoints(after)[0][1]).toBeCloseTo(shapePoints(before)[0][1], 1);
  expect(shapePoints(after)[2][0]).toBeCloseTo(160, 1);
  expect(shapePoints(after)[2][1]).toBeCloseTo(150, 1);
  expect(resizeRect(rect(50, 50, 20, 20), 1, 0, [100, 999])).toMatchObject({ x: 70, w: 60, h: 20 });
  expect(resizeRect(rect(50, 50, 20, 20), 1, 0, [0, 0]).w).toBe(10);
});

test("rotation", () => {
  expect(rotationTowards(rect(50, 50, 10, 10), [100, 51])).toBe(90);
  expect(rotationTowards(rect(50, 50, 10, 10), [50, 0])).toBe(0);
  expect(rotateShape(rect(0, 0, 1, 1, 350), 15).rotation).toBe(5);
  expect(rotateShape({ type: "polyline", points: [[0, 0], [10, 0]], thickness: 1 }, 90).points).toEqual([[5, -5], [5, 5]]);
});

test("entrances face outwards whichever way the outline was drawn", () => {
  expect(entranceOf(rect(50, 50, 20, 20), { edge: 2, offset: 0.5 })).toMatchObject({ point: [50, 60] });
  expect(entranceOf(rect(50, 50, 20, 20), { edge: 2, offset: 0.5 }).outward[1]).toBeCloseTo(1);
  const reversed = { type: "polygon", points: [[0, 0], [0, 10], [10, 10], [10, 0]] };
  expect(entranceOf(reversed, { edge: 1, offset: 0.5 }).outward[1]).toBeCloseTo(1);
});

test("labels sit inside the shape", () => {
  const ell = { type: "polygon", points: [[0, 0], [100, 0], [100, 100], [60, 100], [60, 40], [0, 40]] };
  const box = labelBox(ell);
  expect(box.y < 40 || box.x > 60).toBe(true);
  expect(box.width).toBeGreaterThan(35);
  expect(labelBox(rect(5, 5, 100, 20))).toEqual({ x: 5, y: 5, width: 100, height: 20 });
  expect(labelBox(rect(5, 5, 100, 20, 90)).width).toBeCloseTo(20);
});

test("self-crossing outlines and map limits", () => {
  expect(crossesItself([[0, 0], [10, 10], [10, 0], [0, 10]])).toBe(true);
  expect(crossesItself([[0, 0], [10, 0], [10, 10], [0, 10]])).toBe(false);
  expect(crossesItself([[0, 0], [10, 0], [5, 9]])).toBe(false);
  const map = { width: 100, height: 50 };
  expect(isInsideMap(rectBetween([100, 50], [0, 0]), map)).toBe(true);
  expect(isInsideMap(rect(95, 25, 20, 10), map)).toBe(false);
});
