import { shapeBounds } from "../shared/geometry";
import {
  createFeature, dragFeature, duplicateFeature, findIssues, insertPoint, missingStalls, newOverlap,
  overlapsOf, placesFromStalls, removePoint, setPlaceType, shapeProblem,
} from "./features";
import { historyReducer, startHistory } from "./history";

const map = { width: 1000, height: 500 };
const place = (x, y, extra) => ({
  ...createFeature("place", { type: "rect", x, y, w: 60, h: 60, rotation: 0 }, "stall", []),
  ...extra,
});

test("new places get the next free name and an entrance; gates need none", () => {
  const first = place(100, 100);
  expect(first).toMatchObject({ label: "Stall 1", entrance: { edge: 2 } });
  expect(createFeature("place", first.shape, "stall", [first]).label).toBe("Stall 2");
  expect(createFeature("place", first.shape, "entry", []).entrance).toBeNull();
  expect(setPlaceType(setPlaceType(first, "exit"), "stall").entrance).toEqual({ edge: 0, offset: 0.5 });
});

test("dragging snaps to the grid and stays on the map", () => {
  const moved = dragFeature(place(100, 100), 12, 13, map, true);
  expect([moved.shape.x, moved.shape.y]).toEqual([110, 115]);
  expect(shapeBounds(dragFeature(place(100, 100), 5000, -5000, map, true).shape)).toMatchObject({ right: 1000, top: 0 });
});

test("a new overlap is blocked, an old one can be reduced", () => {
  const [a, b, c] = [place(100, 100), place(120, 100), place(300, 100)];
  const all = [a, b, c];
  expect(newOverlap(c, { ...c, shape: { ...c.shape, x: 160 } }, all).id).toBe(b.id);
  expect(newOverlap(b, { ...b, shape: { ...b.shape, x: 130 } }, all)).toBeNull();
  expect(newOverlap(null, place(500, 100), all)).toBeNull();
});

test("a duplicate lands in the nearest free spot, unlinked and renamed", () => {
  const original = place(100, 100, { stallId: "s1" });
  const copy = duplicateFeature(original, [original], map);
  expect(copy).toMatchObject({ stallId: null, label: "Stall 2" });
  expect(copy.shape.x).toBe(165);
  expect(overlapsOf(copy, [original])).toEqual([]);
  const huge = place(500, 250, { shape: { type: "rect", x: 500, y: 250, w: 1000, h: 500, rotation: 0 } });
  expect(duplicateFeature(huge, [huge], map)).toBeNull();
});

test("live stalls are added without overlaps and keep their link", () => {
  const stalls = [
    { _id: "1", name: "Exit", type: "exit", x: 87.5, y: 87.5 },
    { _id: "2", name: "VR", type: "game", x: 87.5, y: 87.5 },
    { _id: "3", name: "Odd", type: "mystery", x: 0, y: 0 },
  ];
  const places = placesFromStalls(stalls, [], map);
  expect(places.map((p) => [p.stallId, p.placeType])).toEqual([["1", "exit"], ["2", "game"], ["3", "other"]]);
  expect(places[0].shape).toMatchObject({ x: 875, y: 437.5 });
  expect(findIssues(places, map)).toEqual([]);
  expect(missingStalls(stalls, places.slice(0, 1)).map((s) => s._id)).toEqual(["2", "3"]);
});

test("adding and removing corners keeps the entrance on its side", () => {
  const shape = { type: "polygon", points: [[0, 0], [100, 0], [100, 100], [0, 100]] };
  const polygon = { ...place(0, 0), shape, entrance: { edge: 2, offset: 0.5 } };
  const more = insertPoint(polygon, 0, [50, -10]);
  expect(more.shape.points).toHaveLength(5);
  expect(more.entrance.edge).toBe(3);
  expect(removePoint(more, 1)).toEqual(polygon);
  expect(removePoint({ ...polygon, shape: { type: "polygon", points: shape.points.slice(1) } }, 0)).toBeNull();
});

test("unusable shapes are explained", () => {
  expect(shapeProblem({ type: "polygon", points: [[0, 0], [100, 100], [100, 0], [0, 90]] })).toMatch(/crosses/);
  expect(shapeProblem({ type: "rect", x: 5, y: 5, w: 1, h: 1, rotation: 0 })).toMatch(/small/);
  expect(shapeProblem({ type: "polyline", points: [[0, 0], [1, 0]], thickness: 6 })).toMatch(/short/);
  expect(shapeProblem({ type: "polyline", points: [[0, 0], [50, 0]], thickness: 6 })).toBeNull();
});

test("issues list overlaps, names and shapes off the map", () => {
  const texts = findIssues(
    [place(100, 100, { label: "Tea" }), place(120, 100, { label: "tea " }), place(990, 100, { label: "" })],
    map
  ).map((issue) => issue.text);
  expect(texts).toEqual([
    "Two places are named “tea”",
    "tea overlaps Tea",
    "Unnamed stall is partly outside the map",
    "A stall has no name",
  ]);
});

test("undo, redo and merged typing", () => {
  const run = (state, ...actions) => actions.reduce(historyReducer, state);
  const commit = (document, mergeKey) => ({ type: "commit", document, mergeKey });
  let state = run(startHistory("a"), commit("b"), commit("c1", "name"), commit("c2", "name"));
  state = run(state, { type: "undo" });
  expect(state.present).toBe("b");
  state = run(state, { type: "redo" });
  expect(state.present).toBe("c2");
  state = run(state, { type: "undo" }, { type: "undo" }, { type: "undo" });
  expect(state.present).toBe("a");
  state = run(state, commit("d"), { type: "redo" });
  expect(state.present).toBe("d");
});
