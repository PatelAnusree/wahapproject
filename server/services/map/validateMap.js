/** Decides whether a map can be published. Errors block publishing; warnings do not. */
const { boundsOf, crossesItself, polygonsOverlap, prepareShape, shapePoints } = require("./geometry");
const { buildGrid, isGate, labelAreas } = require("./navGrid");

const SMALLEST_AREA = 4; // cells; specks smaller than this are rounding, not a separate area

const validateMap = (geometry) => {
  const { width, height, features, metersPerUnit } = geometry;
  const errors = [];
  const warnings = [];
  const error = (code, message, featureId = null) => errors.push({ code, message, featureId });
  const warn = (code, message, featureId = null) => warnings.push({ code, message, featureId });

  const places = features.filter((feature) => feature.kind === "place");
  const corridors = features.filter((feature) => feature.kind === "corridor");
  const nameOf = (feature) => (feature.kind === "place" && feature.label.trim()) || `This ${feature.placeType || feature.kind}`;

  for (const feature of features) {
    const points = shapePoints(feature.shape);
    const box = boundsOf(points);
    if (box.left < -0.01 || box.top < -0.01 || box.right > width + 0.01 || box.bottom > height + 0.01) {
      error("OUTSIDE_MAP", `${nameOf(feature)} is partly outside the map.`, feature.id);
    }
    if (feature.shape.type === "polygon" && crossesItself(points)) {
      error("CROSSES_ITSELF", `The outline of ${nameOf(feature)} crosses itself.`, feature.id);
    }
  }

  const names = new Set();
  places.forEach((place, index) => {
    const name = place.label.trim().toLowerCase();
    if (!name) error("NO_NAME", `A ${place.placeType} has no name.`, place.id);
    else if (names.has(name)) error("DUPLICATE_NAME", `Two places are named "${place.label.trim()}".`, place.id);
    names.add(name);
    if (!isGate(place) && !place.entrance) error("NO_ENTRANCE", `${nameOf(place)} has no entrance.`, place.id);
    for (const other of places.slice(0, index)) {
      if (polygonsOverlap(shapePoints(place.shape), shapePoints(other.shape))) {
        error("OVERLAP", `${nameOf(place)} overlaps ${nameOf(other)}.`, place.id);
      }
    }
  });

  const entries = places.filter((place) => place.placeType === "entry");
  if (!corridors.length) error("NO_CORRIDOR", "Draw at least one corridor, so people have somewhere to walk.");
  if (!entries.length) error("NO_ENTRY", "Add an entry, so routes have a starting point.");
  if (!places.some((place) => !isGate(place))) error("NO_PLACES", "Add at least one place for people to visit.");

  const grid = buildGrid(geometry);
  const { labels, sizes } = labelAreas(grid);
  const areaOf = new Map(grid.access.map(({ featureId, cell }) => [featureId, labels[cell]]));
  const entryAreas = new Set(entries.map((entry) => areaOf.get(entry.id)).filter(Boolean));

  for (const place of places) {
    if (!isGate(place) && !place.entrance) continue;
    if (!areaOf.has(place.id)) {
      error("NOT_CONNECTED", isGate(place)
        ? `${nameOf(place)} is blocked.`
        : `The entrance of ${nameOf(place)} does not open onto a corridor. Move it, or choose another side.`, place.id);
    } else if (entryAreas.size && !entryAreas.has(areaOf.get(place.id))) {
      error("UNREACHABLE", `People cannot walk to ${nameOf(place)} from the entry.`, place.id);
    }
  }

  // Name the corridor each cut-off area belongs to, so the organizer can find it.
  if (entryAreas.size) {
    const shapes = corridors.map((corridor) => ({ corridor, shape: prepareShape(corridor.shape) }));
    const reported = new Set(entryAreas);
    labels.forEach((label, cell) => {
      if (!label || reported.has(label) || sizes[label] < SMALLEST_AREA) return;
      reported.add(label);
      const x = ((cell % grid.cols) + 0.5) * grid.cellSize;
      const y = (Math.floor(cell / grid.cols) + 0.5) * grid.cellSize;
      const owner = shapes.find(({ shape }) => shape.contains(x, y));
      warn("DISCONNECTED", "Part of a corridor is cut off from the entry.", owner?.corridor.id);
    });
  }

  const solid = places.filter((place) => !isGate(place)).map((place) => ({ place, points: shapePoints(place.shape) }));
  for (const corridor of corridors) {
    const { shape } = corridor;
    const narrowest = shape.type === "rect" ? Math.min(shape.w, shape.h) : shape.type === "polyline" ? shape.thickness : Infinity;
    if (narrowest < grid.cellSize * 2) {
      warn("NARROW", "A corridor is very narrow. Widen it, or choose finer route detail.", corridor.id);
    }
    // With islands of ground on it, a walkway's outline also surrounds places that are not in the way.
    if (shape.type === "polyline" || corridor.surface === "floor" || features.some((feature) => feature.kind === "ground")) continue;
    const blocker = solid.find(({ points }) => polygonsOverlap(points, shapePoints(shape)));
    if (blocker) warn("COVERS_CORRIDOR", `${nameOf(blocker.place)} covers part of a corridor.`, blocker.place.id);
  }
  if (!places.some((place) => place.placeType === "exit")) warn("NO_EXIT", "There is no exit on the map.");
  if (!metersPerUnit) warn("NO_SCALE", "The real scale is not set, so walking distances cannot be shown.");

  return { errors, warnings, grid };
};

module.exports = validateMap;
