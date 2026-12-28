/**
 * Checks and cleans map shapes sent by the editor. See MAP_ENHANCEMENT_PLAN.md, section 8.2.
 *
 * Only known fields are kept. Unfinished work is allowed in a draft (missing names,
 * overlaps, shapes left outside after the plan changed); publishing applies those rules.
 */
const HttpError = require("../httpError");
const { NAV_DEFAULTS } = require("./navGrid");

const LIMITS = { features: 2000, points: 400, label: 80, thickness: 200 };
// Drafts may keep shapes outside the 0-1000 map, for example after the plan was replaced.
const MIN_COORDINATE = -2000;
const MAX_COORDINATE = 3000;

const PLACE_TYPES = ["stall", "stage", "restroom", "food", "help", "entry", "exit", "game", "other"];
const GATE_TYPES = ["entry", "exit"];
const SHAPES_BY_KIND = {
  place: ["rect", "polygon"],
  corridor: ["rect", "polygon", "polyline"],
  ground: ["rect", "polygon"],
  wall: ["polyline"],
  obstacle: ["rect", "polygon"],
  restricted: ["rect", "polygon"],
};

// How a shape looks. Only `ground` changes where people can walk: it covers walkways drawn before it.
const LOOKS = {
  corridor: { field: "surface", values: ["path", "floor"] },
  ground: { field: "surface", values: ["grass", "paving", "water"], fallback: "grass" },
  obstacle: { field: "look", values: ["barrier", "tree"] },
};

const fail = (index, message) => {
  throw new HttpError(400, "INVALID_FEATURE", `Shape ${index + 1}: ${message}`);
};

const readNumber = (value, min, max, index, name) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    fail(index, `${name} must be a number from ${min} to ${max}.`);
  }
  return Math.round(value * 1000) / 1000;
};

const readShape = (shape, kind, index) => {
  if (!shape || typeof shape !== "object" || !SHAPES_BY_KIND[kind].includes(shape.type)) {
    fail(index, `a ${kind} must be one of: ${SHAPES_BY_KIND[kind].join(", ")}.`);
  }
  const coordinate = (value, name) => readNumber(value, MIN_COORDINATE, MAX_COORDINATE, index, name);

  if (shape.type === "rect") {
    return {
      type: "rect",
      x: coordinate(shape.x, "x"),
      y: coordinate(shape.y, "y"),
      w: readNumber(shape.w, 1, 1000, index, "Width"),
      h: readNumber(shape.h, 1, 1000, index, "Height"),
      rotation: readNumber(shape.rotation ?? 0, -360, 360, index, "Rotation"),
    };
  }

  const minimum = shape.type === "polygon" ? 3 : 2;
  if (!Array.isArray(shape.points) || shape.points.length < minimum || shape.points.length > LIMITS.points) {
    fail(index, `needs ${minimum} to ${LIMITS.points} points.`);
  }
  const points = shape.points.map((point) => {
    if (!Array.isArray(point) || point.length !== 2) fail(index, "each point must be [x, y].");
    return [coordinate(point[0], "x"), coordinate(point[1], "y")];
  });
  return shape.type === "polygon"
    ? { type: "polygon", points }
    : { type: "polyline", points, thickness: readNumber(shape.thickness, 1, LIMITS.thickness, index, "Thickness") };
};

const readPlace = (feature, shape, index, knownStallIds) => {
  if (!PLACE_TYPES.includes(feature.placeType)) fail(index, `type must be one of: ${PLACE_TYPES.join(", ")}.`);
  const label = feature.label ?? "";
  if (typeof label !== "string" || label.length > LIMITS.label) {
    fail(index, `name must be at most ${LIMITS.label} characters.`);
  }

  let entrance = null;
  if (feature.entrance && !GATE_TYPES.includes(feature.placeType)) {
    const sides = shape.type === "rect" ? 4 : shape.points.length;
    if (!Number.isInteger(feature.entrance.edge)) fail(index, "entrance side must be a whole number.");
    entrance = {
      edge: readNumber(feature.entrance.edge, 0, sides - 1, index, "Entrance side"),
      offset: readNumber(feature.entrance.offset, 0, 1, index, "Entrance position"),
    };
  }

  // A stall deleted from the live map must not block saving, so an unknown link is dropped.
  const stallId = knownStallIds.has(feature.stallId) ? feature.stallId : null;
  return { placeType: feature.placeType, label, stallId, entrance };
};

const cleanFeatures = (features, stallIds = []) => {
  if (!Array.isArray(features) || features.length > LIMITS.features) {
    throw new HttpError(400, "INVALID_FEATURES", `A map can have at most ${LIMITS.features} shapes.`);
  }
  const available = new Set(stallIds.map(String));
  const seen = new Set();

  return features.map((feature, index) => {
    if (!feature || typeof feature !== "object") fail(index, "is not valid.");
    const { id, kind } = feature;
    if (typeof id !== "string" || !/^[\w-]{1,40}$/.test(id) || seen.has(id)) fail(index, "needs its own id.");
    seen.add(id);
    if (typeof kind !== "string" || !Object.hasOwn(SHAPES_BY_KIND, kind)) fail(index, "has an unknown kind.");

    const shape = readShape(feature.shape, kind, index);
    if (kind !== "place") {
      const look = LOOKS[kind];
      const value = look && (look.values.includes(feature[look.field]) ? feature[look.field] : look.fallback);
      return { id, kind, shape, ...(value ? { [look.field]: value } : {}) };
    }

    const place = readPlace(feature, shape, index, available);
    if (place.stallId) available.delete(place.stallId); // One shape per stall.
    return { id, kind, shape, ...place };
  });
};

const cleanMetersPerUnit = (value) => {
  if (value === null || value === undefined) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0.0001 || value > 100) {
    throw new HttpError(400, "INVALID_SCALE", "The map scale is not valid.");
  }
  return value;
};

/** Route settings: grid detail, distance kept from walls, and 4- or 8-way movement. */
const cleanNav = (nav) => {
  if (nav === null || nav === undefined) return { ...NAV_DEFAULTS };
  const { cellSize, clearance, movement } = { ...NAV_DEFAULTS, ...nav };
  const valid =
    typeof cellSize === "number" && cellSize >= 2.5 && cellSize <= 10 &&
    typeof clearance === "number" && clearance >= 0 && clearance <= 30 &&
    (movement === 4 || movement === 8);
  if (!valid) throw new HttpError(400, "INVALID_NAV", "The route settings are not valid.");
  return { cellSize, clearance, movement };
};

module.exports = { LIMITS, PLACE_TYPES, cleanFeatures, cleanMetersPerUnit, cleanNav };
