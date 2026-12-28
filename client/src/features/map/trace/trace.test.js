import { buildFeatures } from "./buildFeatures";
import { groupWords, nameFrom, typeOfName } from "./names";
import { segmentPlan } from "./segment";
import { crossesItself } from "../shared/geometry";

const COLORS = { grass: [205, 225, 176], path: [244, 237, 220], stall: [247, 197, 159], dark: [70, 70, 70], tree: [79, 138, 60] };

/** A small site plan: a square path around a lawn with one stall, a crate on the path and a tree outside. */
const drawPlan = () => {
  const [width, height] = [400, 300];
  const data = new Uint8ClampedArray(width * height * 4);
  const fill = (x, y, w, h, color) => {
    for (let row = y; row < y + h; row += 1) for (let col = x; col < x + w; col += 1) data.set([...COLORS[color], 255], (row * width + col) * 4);
  };
  fill(0, 0, width, height, "grass");
  fill(60, 50, 280, 200, "path");
  fill(110, 100, 180, 100, "grass");
  fill(160, 120, 70, 50, "stall");
  fill(180, 215, 18, 18, "dark");
  fill(10, 130, 24, 24, "tree");
  fill(60, 235, 50, 65, "path");
  return { data, width, height };
};

const words = [
  { text: "CHAI", confidence: 95, x: 185, y: 145, w: 25, h: 10 },
  { text: "POINT", confidence: 95, x: 212, y: 145, w: 28, h: 10 },
  { text: "ENTRY", confidence: 95, x: 85, y: 285, w: 30, h: 10 },
];

let id = 0;
const build = (options) => buildFeatures(segmentPlan(drawPlan(), options), words, { width: 1000, height: 750 }, () => `f${(id += 1)}`);

test("a plan becomes walkways, ground, places and obstacles", () => {
  const { features, summary, nav } = build();
  const places = features.filter(({ kind }) => kind === "place");
  expect(places.map(({ label, placeType }) => [label, placeType])).toEqual([["Chai Point", "food"], ["Entry", "entry"]]);
  expect(summary).toEqual({ places: 2, obstacles: 1, trees: 1 });
  expect(features.some(({ kind, surface }) => kind === "ground" && surface === "grass")).toBe(true);
  expect(nav.movement).toBe(8);
  features.filter(({ shape }) => shape.type === "polygon").forEach(({ shape }) => expect(crossesItself(shape.points)).toBe(false));
  // The stall stands on the lawn, so a short path joins its door to the walkway.
  expect(places[0].entrance).not.toBeNull();
  expect(features.some(({ kind, shape }) => kind === "corridor" && shape.type === "polyline")).toBe(true);
});

test("the organizer can point at the walkway", () => {
  const plan = segmentPlan(drawPlan(), { walkwayAt: [70, 60] });
  expect(plan.walkways).toHaveLength(1);
});

test("names are tidied and give a type", () => {
  const word = (text, x, y, confidence = 90) => ({ text, x, y, w: 30, h: 10, confidence });
  expect(nameFrom([word("STAGE", 50, 0), word("MAIN", 10, 1), word("~", 90, 0, 20)])).toBe("Main Stage");
  expect(groupWords([word("FOOD", 0, 0), word("COURT", 0, 14), word("Exit", 300, 0)]).map(({ name }) => name)).toEqual(["Food Court", "Exit"]);
  expect(["Red Gate", "Way out", "Washrooms", "Biryani House", "First Aid", "Pottery"].map(typeOfName)).toEqual(["entry", "exit", "restroom", "food", "help", "stall"]);
});
