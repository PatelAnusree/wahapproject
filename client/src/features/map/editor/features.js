/** Creating, changing and checking map features. Every function returns new objects. */
import {
  crossesItself, isInsideMap, moveShape, polygonArea, polygonsOverlap, shapeBounds, shapePoints,
} from "../shared/geometry";
import { featureName, isGate, placeStyle } from "../render/theme";

export const GRID = 5;
export const DEFAULT_PLACE_SIZE = 60;
export const DEFAULT_THICKNESS = { wall: 6, corridor: 40 };

export const SHAPES_BY_KIND = {
  place: ["rect", "polygon"],
  corridor: ["polyline", "rect", "polygon"],
  ground: ["polygon", "rect"],
  wall: ["polyline"],
  obstacle: ["rect", "polygon"],
  restricted: ["rect", "polygon"],
};

export const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, "0")).join("");

export const snapPoint = ([x, y], enabled = true) =>
  enabled ? [Math.round(x / GRID) * GRID, Math.round(y / GRID) * GRID] : [x, y];

export const clampPoint = ([x, y], map) => [
  Math.min(Math.max(x, 0), map.width),
  Math.min(Math.max(y, 0), map.height),
];

const nextLabel = (placeType, features) => {
  const base = placeStyle(placeType).label;
  const used = new Set(features.map((feature) => feature.label?.trim().toLowerCase()));
  let number = 1;
  while (used.has(`${base} ${number}`.toLowerCase())) number += 1;
  return `${base} ${number}`;
};

export const createFeature = (kind, shape, placeType, features) => {
  const feature = { id: newId(), kind, shape };
  if (kind === "ground") return { ...feature, surface: "grass" };
  if (kind !== "place") return feature;
  return {
    ...feature,
    placeType,
    label: nextLabel(placeType, features),
    stallId: null,
    entrance: isGate(placeType) ? null : { edge: shape.type === "rect" ? 2 : 0, offset: 0.5 },
  };
};

export const setPlaceType = (feature, placeType) => ({
  ...feature,
  placeType,
  entrance: isGate(placeType) ? null : feature.entrance || { edge: 0, offset: 0.5 },
});

/** Turn an obstacle into a place, or a place into an obstacle, where detection got it wrong. */
export const convertFeature = ({ id, kind, shape }, features) =>
  kind === "place" ? { id, kind: "obstacle", shape, look: "barrier" } : { ...createFeature("place", shape, "stall", features), id };

/** Why a finished outline cannot be used, or null. */
export const shapeProblem = (shape) => {
  if (shape.type === "polyline") {
    const length = shape.points.reduce(
      (sum, [x, y], i) => (i ? sum + Math.hypot(x - shape.points[i - 1][0], y - shape.points[i - 1][1]) : 0),
      0
    );
    return length < GRID ? "That line is too short." : null;
  }
  const points = shapePoints(shape);
  if (points.length < 3 || polygonArea(points) < 25) return "That shape is too small.";
  if (shape.type === "polygon" && crossesItself(points)) return "The outline crosses itself.";
  return null;
};

export const overlapsOf = (feature, features) => {
  if (feature.kind !== "place") return [];
  const points = shapePoints(feature.shape);
  return features
    .filter((other) => other.kind === "place" && other.id !== feature.id)
    .filter((other) => polygonsOverlap(points, shapePoints(other.shape)))
    .map((other) => other.id);
};

/**
 * The place this change would newly overlap, if any. Overlaps that already existed
 * (from an imported map) do not block, so they can be fixed step by step.
 */
export const newOverlap = (before, after, features) => {
  const existing = before ? overlapsOf(before, features) : [];
  const id = overlapsOf(after, features).find((other) => !existing.includes(other));
  return id ? features.find((feature) => feature.id === id) : null;
};

/** Move by a drag distance, lining the shape up with the grid and keeping it on the map. */
export const dragFeature = (feature, dx, dy, map, snap) => {
  const bounds = shapeBounds(feature.shape);
  const [left, top] = snapPoint([bounds.left + dx, bounds.top + dy], snap);
  const limit = (value, max) => Math.max(0, Math.min(value, max));
  const x = limit(left, map.width - (bounds.right - bounds.left));
  const y = limit(top, map.height - (bounds.bottom - bounds.top));
  return { ...feature, shape: moveShape(feature.shape, x - bounds.left, y - bounds.top) };
};

/** Nearest position where a place fits without overlapping, or null. */
export const findFreeSpot = (feature, features, map) => {
  const fits = (candidate) => isInsideMap(candidate.shape, map) && overlapsOf(candidate, features).length === 0;
  if (fits(feature)) return feature;

  const bounds = shapeBounds(feature.shape);
  const stepX = bounds.right - bounds.left + GRID;
  const stepY = bounds.bottom - bounds.top + GRID;
  const rings = Math.ceil(Math.max(map.width / stepX, map.height / stepY));
  for (let ring = 1; ring <= rings; ring += 1) {
    const options = [];
    for (let i = -ring; i <= ring; i += 1) {
      for (let j = -ring; j <= ring; j += 1) {
        if (Math.max(Math.abs(i), Math.abs(j)) === ring) options.push([i * stepX, j * stepY]);
      }
    }
    // Nearest first; to the right, then below, when equally near.
    options.sort((a, b) => Math.hypot(...a) - Math.hypot(...b) || b[0] - a[0] || b[1] - a[1]);
    for (const [dx, dy] of options) {
      const candidate = { ...feature, shape: moveShape(feature.shape, dx, dy) };
      if (fits(candidate)) return candidate;
    }
  }
  return null;
};

export const duplicateFeature = (feature, features, map) => {
  const copy = { ...feature, id: newId() };
  if (feature.kind !== "place") return dragFeature(copy, 4 * GRID, 4 * GRID, map, false);
  return findFreeSpot(
    { ...copy, stallId: null, label: nextLabel(feature.placeType, features) },
    features,
    map
  );
};

/** Add live-map stalls (0-100 positions) as places, keeping the link to each stall. */
export const placesFromStalls = (stalls, features, map) => {
  const size = Math.min(DEFAULT_PLACE_SIZE, map.width / 5, map.height / 5);
  const added = [];
  for (const stall of stalls) {
    const { placeType, entrance } = createFeature("place", { type: "rect" }, stall.type, []);
    const known = placeStyle(placeType) !== placeStyle("other");
    const draft = {
      id: newId(),
      kind: "place",
      placeType: known ? placeType : "other",
      label: String(stall.name || "").slice(0, 80),
      stallId: stall._id,
      entrance,
      shape: { type: "rect", x: 0, y: 0, w: size, h: size, rotation: 0 },
    };
    const centred = dragFeature(
      draft,
      (stall.x / 100) * map.width,
      (stall.y / 100) * map.height,
      map,
      false
    );
    added.push(findFreeSpot(centred, [...features, ...added], map) || centred);
  }
  return added;
};

export const missingStalls = (stalls, features) => {
  const linked = new Set(features.map((feature) => feature.stallId).filter(Boolean));
  return stalls.filter((stall) => !linked.has(stall._id));
};

export const movePoint = (feature, index, point) => ({
  ...feature,
  shape: { ...feature.shape, points: feature.shape.points.map((old, i) => (i === index ? point : old)) },
});

/** Add a corner on side `edge`, keeping the entrance on the same side. */
export const insertPoint = (feature, edge, point) => {
  const points = [...feature.shape.points];
  points.splice(edge + 1, 0, point);
  const entrance =
    feature.entrance && edge < feature.entrance.edge
      ? { ...feature.entrance, edge: feature.entrance.edge + 1 }
      : feature.entrance;
  return { ...feature, shape: { ...feature.shape, points }, ...(feature.kind === "place" ? { entrance } : {}) };
};

/** Remove a corner, or return null if the shape would no longer be valid. */
export const removePoint = (feature, index) => {
  const { shape } = feature;
  if (shape.type === "rect" || shape.points.length <= (shape.type === "polygon" ? 3 : 2)) return null;
  const points = shape.points.filter((_, i) => i !== index);
  const entrance = feature.entrance && {
    ...feature.entrance,
    edge: Math.min(index <= feature.entrance.edge ? Math.max(feature.entrance.edge - 1, 0) : feature.entrance.edge, points.length - 1),
  };
  return { ...feature, shape: { ...shape, points }, ...(feature.kind === "place" ? { entrance } : {}) };
};

/** Things to fix before the map can be published. */
export const findIssues = (features, map) => {
  const issues = [];
  const names = new Map();
  features.forEach((feature, index) => {
    if (!isInsideMap(feature.shape, map)) {
      issues.push({ id: feature.id, text: `${featureName(feature)} is partly outside the map` });
    }
    if (feature.kind !== "place") return;

    const name = feature.label.trim().toLowerCase();
    if (!name) issues.push({ id: feature.id, text: `A ${placeStyle(feature.placeType).label.toLowerCase()} has no name` });
    else if (names.has(name)) issues.push({ id: feature.id, text: `Two places are named “${feature.label.trim()}”` });
    names.set(name, feature.id);

    for (const otherId of overlapsOf(feature, features.slice(0, index))) {
      const other = features.find(({ id }) => id === otherId);
      issues.push({ id: feature.id, text: `${featureName(feature)} overlaps ${featureName(other)}` });
    }
  });
  return issues;
};
