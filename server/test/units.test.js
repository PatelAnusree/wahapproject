const test = require("node:test");
const assert = require("node:assert/strict");
const { toMapSize } = require("../services/map/mapSize");
const { LAYOUT_TYPES, detectMime, inspectImage, readDimensions } = require("../services/imageFile");
const { cleanFeatures, cleanMetersPerUnit } = require("../services/map/draftGeometry");
const { svg } = require("./helpers");

const png = (width, height) => {
  const buffer = Buffer.alloc(33);
  Buffer.from("89504e470d0a1a0a0000000d49484452", "hex").copy(buffer);
  buffer.writeUInt32BE(width, 16);
  buffer.writeUInt32BE(height, 20);
  return buffer;
};

/** Smallest JPEG header with an EXIF orientation tag. */
const jpeg = (width, height, orientation) => {
  const tiff = Buffer.from("4d4d002a00000008000101120003000000010000000000000000", "hex");
  tiff.writeUInt16BE(orientation, 18);
  const exif = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, 0, exif.length + 2]), exif]);
  const sof = Buffer.from("ffc0001108000000000301220002110103110100", "hex");
  sof.writeUInt16BE(height, 5);
  sof.writeUInt16BE(width, 7);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app1, sof, Buffer.alloc(16)]);
};

test("map size keeps proportions with a long side of 1000", () => {
  assert.deepEqual(toMapSize(1600, 900), { width: 1000, height: 562.5 });
  assert.deepEqual(toMapSize(900, 1600), { width: 562.5, height: 1000 });
  assert.deepEqual(toMapSize(300, 300), { width: 1000, height: 1000 });
  assert.deepEqual(toMapSize(3200, 1800), toMapSize(1600, 900));
});

test("map size rejects unusable input", () => {
  for (const [w, h] of [[0, 5], [-1, 5], ["x", 5], [undefined, 5], [Infinity, 5], [1100, 100]]) {
    assert.throws(() => toMapSize(w, h), { code: "INVALID_SIZE" });
  }
});

test("image type comes from content", () => {
  assert.equal(detectMime(png(1, 1)), "image/png");
  assert.equal(detectMime(Buffer.from(svg())), "image/svg+xml");
  assert.equal(detectMime(Buffer.from(`<?xml version="1.0"?>\n<!-- made by hand -->\n${svg()}`)), "image/svg+xml");
  assert.equal(detectMime(Buffer.from("<html><svg></svg></html>")), null);
  assert.equal(detectMime(Buffer.from("tiny")), null);
});

test("SVG with active content is refused", () => {
  for (const bad of [
    "<script>1</script>",
    '<rect onclick="x()"/>',
    '<a href="javascript:x()"/>',
    "<foreignObject/>",
    "<svg:script>1</svg:script>",
  ]) {
    assert.throws(() => inspectImage(Buffer.from(svg(bad)), LAYOUT_TYPES), { code: "UNSAFE_SVG" }, bad);
  }
  assert.equal(inspectImage(Buffer.from(svg("<text>Station one</text>")), LAYOUT_TYPES).extension, "svg");
});

test("dimensions follow EXIF rotation", () => {
  assert.deepEqual(readDimensions(png(640, 480)), { width: 640, height: 480 });
  assert.deepEqual(readDimensions(jpeg(640, 480, 1)), { width: 640, height: 480 });
  assert.deepEqual(readDimensions(jpeg(640, 480, 6)), { width: 480, height: 640 });
  assert.throws(() => readDimensions(Buffer.from("not an image at all")), { code: "UNREADABLE_IMAGE" });
});

test("invalid map shapes are refused", () => {
  const rect = { type: "rect", x: 1, y: 1, w: 10, h: 10, rotation: 0 };
  const place = { id: "a", kind: "place", placeType: "stall", label: "A", shape: rect };
  const polygon = (points) => ({ type: "polygon", points });
  assert.equal(cleanFeatures([place]).length, 1);
  assert.equal(cleanFeatures([{ ...place, placeType: "entry", entrance: { edge: 0, offset: 0 } }])[0].entrance, null);

  for (const bad of [
    null,
    { ...place, id: "a b" },
    { ...place, kind: "toString" },
    { ...place, placeType: "zzz" },
    { ...place, label: 5 },
    { ...place, label: "x".repeat(81) },
    { ...place, shape: { ...rect, x: NaN } },
    { ...place, shape: { ...rect, x: "1" } },
    { ...place, shape: { ...rect, x: 1e9 } },
    { ...place, shape: { ...rect, w: 0 } },
    { ...place, shape: polygon([[0, 0], [1, 1]]) },
    { ...place, shape: polygon([[0, 0], [1, 1], [1]]) },
    { ...place, shape: polygon(Array(401).fill([0, 0])) },
    { ...place, entrance: { edge: 4, offset: 0.5 } },
    { ...place, entrance: { edge: 0.5, offset: 0.5 } },
    { ...place, entrance: { edge: 0, offset: 2 } },
    { id: "a", kind: "wall", shape: rect },
    { id: "a", kind: "wall", shape: { type: "polyline", points: [[0, 0], [1, 1]] } },
  ]) {
    assert.throws(() => cleanFeatures([bad]), { code: "INVALID_FEATURE" }, JSON.stringify(bad));
  }
  assert.throws(() => cleanFeatures([place, place]), { code: "INVALID_FEATURE" });
  assert.throws(() => cleanFeatures("x"), { code: "INVALID_FEATURES" });
  assert.throws(() => cleanFeatures(Array(2001).fill(place)), { code: "INVALID_FEATURES" });
  for (const bad of [0, -1, "1", Infinity]) assert.throws(() => cleanMetersPerUnit(bad), { code: "INVALID_SCALE" });
});

test("map shapes keep how they look, but only known values", () => {
  const { cleanFeatures } = require("../services/map/draftGeometry");
  const shape = { type: "rect", x: 10, y: 10, w: 10, h: 10, rotation: 0 };
  const clean = cleanFeatures([
    { id: "a", kind: "ground", shape, surface: "water" },
    { id: "b", kind: "ground", shape, surface: "<script>" },
    { id: "c", kind: "obstacle", shape, look: "tree" },
    { id: "d", kind: "obstacle", shape },
  ]);
  assert.deepEqual(clean.map(({ surface, look }) => surface || look || null), ["water", "grass", "tree", null]);
});
