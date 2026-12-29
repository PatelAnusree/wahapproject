const test = require("node:test");
const assert = require("node:assert/strict");
const { buildMarkerMap } = require("../services/map/markerMap");
const { LAYOUTS } = require("../services/map/venueLayouts");
const { cleanFeatures } = require("../services/map/draftGeometry");
const validateMap = require("../services/map/validateMap");

const TYPES = ["music", "festival", "exhibition", "comedy", "kids", "food", "wedding", "something else"];
const marker = (id, type, x, y) => ({ _id: `id-${id}`, name: `Place ${id}`, type, x, y });
/** The same numbers every run. */
const crowd = (count, seed, { stage = true, exit = true } = {}) => {
  let n = seed;
  const next = () => (n = (n * 1103515245 + 12345) % 2147483648) / 2147483648 * 100;
  return [
    marker("in", "entry", next(), next()), ...(exit ? [marker("out", "exit", next(), next())] : []), ...(stage ? [marker("st", "stage", next(), next())] : []),
    ...Array.from({ length: count }, (_, i) => marker(i, ["stall", "food", "game", "restroom", "help"][i % 5], next(), next())),
  ];
};

test("every place is on the map, apart from the others, and can be reached", () => {
  for (const type of TYPES) {
    for (let count = 1; count <= 30; count += 1) {
      for (const options of [[{}, { stage: false }, { exit: false }][(count + type.length) % 3]]) {
        const stalls = crowd(count, count * 7 + type.length, options);
        const built = buildMarkerMap(stalls, { type, _id: `event-${count}` });
        const label = `${type} ${count} ${JSON.stringify(options)} ${built.layout}`;
        assert.deepEqual(validateMap(built.geometry).errors, [], label);
        assert.equal(built.nav.access.length, stalls.length, label);
        assert.doesNotThrow(() => cleanFeatures(built.geometry.features), label);
        assert.equal(built.nav.cells.length, built.nav.cols * built.nav.rows);
      }
    }
  }
});

test("different kinds of event get different venues", () => {
  const used = new Set(TYPES.flatMap((type) => [1, 2, 3, 4, 5].map((i) => buildMarkerMap(crowd(7, 3), { type, _id: `e${i}` }).layout)));
  assert.deepEqual([...used].sort(), Object.keys(LAYOUTS).sort());
});

test("the same event always gets the same map", () => {
  const build = () => JSON.stringify(buildMarkerMap(crowd(9, 5), { type: "festival", _id: "e1" }).geometry);
  assert.equal(build(), build());
});

test("places stay on the side where the organizer put them", () => {
  const stalls = [marker("in", "entry", 0, 50), marker("left", "stall", 12, 80), marker("right", "stall", 88, 80)];
  for (const type of TYPES) {
    const { features } = buildMarkerMap(stalls, { type, _id: "e1" }).geometry;
    const x = (id) => features.find((feature) => feature.id === `id-${id}`).shape.x;
    assert.ok(x("left") < x("right"), type);
  }
});

test("unusual lists still get a map", () => {
  assert.equal(buildMarkerMap([]), null);
  const gates = Array.from({ length: 4 }, (_, i) => marker(i, "entry", 10 * i, 50));
  assert.equal(buildMarkerMap([...gates, marker("x", "nonsense", undefined, 5)], { type: "kids" }).nav.access.length, 5);
});
