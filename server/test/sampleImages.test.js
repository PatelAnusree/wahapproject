const test = require("node:test");
const assert = require("node:assert/strict");
const Event = require("../models/event");
const { refreshSampleImages, BETTER } = require("../config/refreshSampleImages");

test("only sample events that still have their first picture are changed", async (t) => {
  const calls = [];
  t.mock.method(Event, "updateMany", async (filter, update) => calls.push({ filter, update }));
  await refreshSampleImages();
  assert.equal(calls.length, BETTER.length);
  for (const { filter, update } of calls) {
    assert.ok(filter.name && filter.eventImage.$regex);
    assert.deepEqual(Object.keys(update.$set), ["eventImage"]);
    assert.ok(!update.$set.eventImage.includes(filter.eventImage.$regex));
  }
});
