/** Turns the areas found in a plan, and the text read from it, into map features. */
import { AREA, isGreen } from "./segment";
import { simplifyOutline } from "./outline";
import { groupWords, isWaterName, nameFrom, typeOfName } from "./names";
import { crossesItself, entranceOf, polygonsOverlap, shapePoints } from "../shared/geometry";

const MAX_POINTS = 380;
const PATH_WIDTH = 18; // map units, for the short path from a door to the walkway
const isGate = (type) => type === "entry" || type === "exit";
const round = (n) => Math.round(n * 10) / 10;

const insideBox = (box, x, y, margin = 0) => {
  const angle = (-box.rotation * Math.PI) / 180;
  const [dx, dy] = [x - box.x, y - box.y];
  const [u, v] = [dx * Math.cos(angle) - dy * Math.sin(angle), dx * Math.sin(angle) + dy * Math.cos(angle)];
  return Math.abs(u) <= box.w / 2 + margin && Math.abs(v) <= box.h / 2 + margin;
};
const gapBetween = (a, b) =>
  Math.hypot(Math.max(0, Math.abs(a.x - b.x) - (a.w + b.w) / 2), Math.max(0, Math.abs(a.y - b.y) - (a.h + b.h) / 2));

/** An outline as a valid map polygon, or null. */
const toPolygon = (outline, k, map) => {
  for (let tolerance = 1.1; tolerance < 12; tolerance *= 1.35) {
    const points = simplifyOutline(outline, tolerance).map(([x, y]) => [
      round(Math.min(Math.max(x * k, 0), map.width)), round(Math.min(Math.max(y * k, 0), map.height)),
    ]);
    if (points.length < 3) return null;
    if (points.length <= MAX_POINTS && !crossesItself(points)) return { type: "polygon", points };
  }
  return null;
};

/** Shortest walk over open ground from a door to a walkway, in map units. */
const pathToWalkway = (from, walkable, k, own) => {
  const { kind, width, height } = walkable;
  const step = 3; // pixels
  const [cols, rows] = [Math.ceil(width / step), Math.ceil(height / step)];
  const cellOf = (x, y) => Math.floor(y / k / step) * cols + Math.floor(x / k / step);
  const start = cellOf(...from);
  if (start < 0 || start >= cols * rows) return null;
  const previous = new Int32Array(cols * rows).fill(-1);
  previous[start] = start;
  const queue = [start];
  const at = (cell) => [((cell % cols) + 0.5) * step, (Math.floor(cell / cols) + 0.5) * step];
  const areaAt = (cell) => {
    const [x, y] = at(cell).map(Math.floor);
    return x < width && y < height ? kind[y * width + x] : AREA.OUTSIDE;
  };
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    if (cell !== start && areaAt(cell) === AREA.WALK) {
      const points = [];
      for (let c = cell; ; c = previous[c]) {
        points.push(at(c).map((n) => n * k));
        if (previous[c] === c) break;
      }
      return points.reverse();
    }
    const col = cell % cols;
    for (const [next, valid] of [[cell - 1, col > 0], [cell + 1, col < cols - 1], [cell - cols, cell >= cols], [cell + cols, cell + cols < cols * rows]]) {
      if (!valid || previous[next] >= 0) continue;
      const area = areaAt(next);
      const [x, y] = at(next).map((n) => n * k);
      const near = Math.hypot(x - from[0], y - from[1]) < 10;
      if (area === AREA.WATER || area === AREA.OUTSIDE || (area === AREA.OBJECT && !near) || own(x, y)) continue;
      previous[next] = cell;
      queue.push(next);
    }
  }
  return null;
};

/**
 * `words` are [{ text, confidence, x, y, w, h }] in the segmented picture's pixels.
 * Returns { features, nav, summary, notes }.
 */
export const buildFeatures = (plan, words, map, newId) => {
  const k = map.width / plan.width;
  const { kind, width, height } = plan;
  const areaAt = (x, y) => {
    const [px, py] = [Math.floor(x / k), Math.floor(y / k)];
    return px >= 0 && py >= 0 && px < width && py < height ? kind[py * width + px] : AREA.OUTSIDE;
  };
  const scaleBox = ({ x, y, w, h, rotation }) => ({ x: x * k, y: y * k, w: w * k, h: h * k, rotation });
  const text = words.map((word) => ({ ...word, x: word.x * k, y: word.y * k, w: word.w * k, h: word.h * k }));
  const used = new Set();
  const notes = [];

  // 1. Boxes carry their name inside them.
  const things = [];
  for (const box of plan.boxes) {
    const shape = scaleBox(box);
    const own = text.filter((word) => insideBox(shape, word.x, word.y));
    own.forEach((word) => used.add(word));
    const name = nameFrom(own);
    // Trees are a stronger green than the tints plans use for stalls.
    const compact = Math.max(shape.w, shape.h) < 90 && Math.max(shape.w, shape.h) < Math.min(shape.w, shape.h) * 1.4;
    if (!name && compact && isGreen(box.color) && box.color[0] < 70) things.push({ ...shape, look: "tree" });
    else if (!name && (box.color[0] < 45 || Math.min(shape.w, shape.h) < 14 || Math.max(shape.w, shape.h) < 26)) things.push({ ...shape, look: "barrier" });
    else things.push({ ...shape, name, place: true, color: box.color });
  }

  const inWater = ({ x, y, w, h }) =>
    [[-1, 0], [1, 0], [0, -1], [0, 1]].filter(([dx, dy]) => areaAt(x + dx * (w / 2 + 6), y + dy * (h / 2 + 6)) === AREA.WATER).length >= 3;

  // 2. Loose things: trees and barriers stop people; bigger drawings may be places.
  for (const blob of plan.blobs) {
    const shape = scaleBox(blob);
    const covered = text.filter((word) => insideBox(shape, word.x, word.y, 2)).reduce((sum, word) => sum + word.w * word.h, 0);
    if (covered > shape.w * shape.h * 0.35) continue; // The letters of a label or title.
    if (inWater(shape)) continue;
    const longest = Math.max(shape.w, shape.h);
    const slim = Math.min(shape.w, shape.h);
    if (slim < 5 || (longest > 120 && slim < 12)) continue; // Edges of areas.
    const compact = longest / slim < 1.6;
    if (blob.green > 0.55 && compact && longest < 70) things.push({ ...shape, look: "tree" });
    else if (blob.onWalkway > 0.5 && (longest < 48 || blob.color[0] < 45 || slim < 16)) things.push({ ...shape, look: "barrier" });
    else if (slim >= 24) things.push({ ...shape, name: "", place: true, loose: true, color: blob.color });
    else if (longest >= 12) things.push({ ...shape, look: blob.green > 0.55 ? "tree" : "barrier" });
  }

  // 3. Names written beside things, water names, and gates that are only text.
  const labels = groupWords(text.filter((word) => !used.has(word)));
  for (const label of labels) {
    if (isWaterName(label.name)) continue;
    const type = typeOfName(label.name);
    const nearest = things
      .filter((thing) => thing.place && !thing.name)
      .map((thing) => ({ thing, gap: gapBetween(thing, label) }))
      .sort((a, b) => a.gap - b.gap)[0];
    if (nearest && nearest.gap < 40) nearest.thing.name = label.name;
    else if (isGate(type)) things.push({ x: label.x, y: label.y, w: Math.max(label.w, 40), h: Math.max(label.h, 30), rotation: 0, name: label.name, place: true });
  }

  // 4. Places: named, typed, kept on the map and not overlapping.
  const places = [];
  const names = new Map();
  let unnamed = 0;
  for (const thing of things.filter(({ place }) => place).sort((a, b) => Number(Boolean(b.name)) - Number(Boolean(a.name)) || b.w * b.h - a.w * a.h)) {
    const placeType = thing.name ? typeOfName(thing.name) : "stall";
    let shape = { type: "rect", x: thing.x, y: thing.y, w: thing.w, h: thing.h, rotation: Math.round(thing.rotation) };
    const grow = isGate(placeType) ? 8 : 0; // Gates reach onto the walkway, so people can pass.
    shape = { ...shape, w: shape.w + grow, h: shape.h + grow };
    const box = () => {
      const points = shapePoints(shape);
      return [Math.min(...points.map((p) => p[0])), Math.max(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[1]))];
    };
    const [left, right, top, bottom] = box();
    if (shape.rotation === 0) {
      const [l, r, t, b] = [Math.max(left, 0), Math.min(right, map.width), Math.max(top, 0), Math.min(bottom, map.height)];
      shape = { ...shape, x: (l + r) / 2, y: (t + b) / 2, w: r - l, h: b - t };
    } else if (left < 0 || top < 0 || right > map.width || bottom > map.height) shape = { ...shape, w: shape.w * 0.8, h: shape.h * 0.8 };
    const hits = () => places.some((other) => polygonsOverlap(shapePoints(shape), shapePoints(other.shape)));
    for (let tries = 0; tries < 8 && hits(); tries += 1) shape = { ...shape, w: shape.w * 0.93, h: shape.h * 0.93 };
    if (hits() || Math.min(shape.w, shape.h) < 10) continue;
    for (const key of ["x", "y", "w", "h"]) shape[key] = round(shape[key]);

    if (!thing.name) unnamed += 1;
    const base = thing.name || "Stall";
    const count = (names.get(base.toLowerCase()) || 0) + 1;
    names.set(base.toLowerCase(), count);
    const label = thing.name && count === 1 ? base : `${base} ${count}`;
    places.push({ id: newId(), kind: "place", shape, placeType, label, stallId: null, entrance: null });
  }

  // 5. Walkways first, then the islands of ground and water that lie on top of them.
  const features = [];
  for (const outline of plan.walkways) {
    const shape = toPolygon(outline, k, map);
    if (shape) features.push({ id: newId(), kind: "corridor", shape, ...(plan.outdoor ? {} : { surface: "floor" }) });
  }
  for (const outline of plan.islands) {
    const shape = toPolygon(outline, k, map);
    if (shape) features.push({ id: newId(), kind: "ground", shape, surface: plan.outdoor ? "grass" : "paving" });
  }
  for (const outline of plan.waters) {
    const shape = toPolygon(outline, k, map);
    if (shape) features.push({ id: newId(), kind: "ground", shape, surface: "water" });
  }

  // 6. A start for every route.
  if (!places.some(({ placeType }) => placeType === "entry")) {
    const edge = [];
    for (let x = 0; x < width; x += 1) edge.push([x, height - 1], [x, 0]);
    for (let y = 0; y < height; y += 1) edge.push([0, y], [width - 1, y]);
    const open = edge.filter(([x, y]) => kind[y * width + x] === AREA.WALK);
    let spot = open[Math.floor(open.length / 2)];
    if (!spot) for (let i = kind.length - 1; i >= 0 && !spot; i -= 1) if (kind[i] === AREA.WALK) spot = [i % width, Math.floor(i / width) - 8];
    if (spot) {
      const size = 40;
      const shape = { type: "rect", x: Math.min(Math.max(spot[0] * k, size / 2), map.width - size / 2), y: Math.min(Math.max(spot[1] * k, size / 2), map.height - size / 2), w: size, h: size, rotation: 0 };
      if (!places.some((other) => polygonsOverlap(shapePoints(shape), shapePoints(other.shape)))) {
        places.push({ id: newId(), kind: "place", shape, placeType: "entry", label: "Entry", stallId: null, entrance: null });
        notes.push("No entry was written on the plan, so one was placed at the edge of a walkway. Move it if needed.");
      }
    }
  }

  // 7. Doors face the nearest walkway. Where there is grass in between, a short path leads there.
  const inPlace = (x, y, except) => places.some((other) => other !== except && insideBox(other.shape, x, y, 3));
  const joinGate = ({ shape }) => {
    let nearest = null;
    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        if (kind[y * width + x] !== AREA.WALK) continue;
        const gap = Math.hypot(Math.max(0, Math.abs(x * k - shape.x) - shape.w / 2), Math.max(0, Math.abs(y * k - shape.y) - shape.h / 2));
        const cost = gap + Math.hypot(x * k - shape.x, y * k - shape.y) * 0.01;
        if (!nearest || cost < nearest.cost) nearest = { cost, gap, x: x * k, y: y * k };
      }
    }
    if (!nearest || nearest.gap > 150) return;
    const length = Math.hypot(nearest.x - shape.x, nearest.y - shape.y) || 1;
    const end = [nearest.x + ((nearest.x - shape.x) / length) * 10, nearest.y + ((nearest.y - shape.y) / length) * 10];
    const thickness = Math.min(40, Math.max(PATH_WIDTH, Math.min(shape.w, shape.h) * 0.7));
    features.push({ id: newId(), kind: "corridor", shape: { type: "polyline", points: [[shape.x, shape.y], end].map((p) => p.map(round)), thickness: round(thickness) } });
  };
  for (const place of places) {
    if (isGate(place.placeType)) {
      joinGate(place);
      continue;
    }
    let best = null;
    [2, 0, 1, 3].forEach((edge) => {
      for (const offset of [0.5, 0.25, 0.75]) {
        const { point, outward } = entranceOf(place.shape, { edge, offset });
        for (let distance = 1; distance <= 150; distance += 2) {
          const [x, y] = [point[0] + outward[0] * distance, point[1] + outward[1] * distance];
          const area = areaAt(x, y);
          if (inPlace(x, y, place) || area === AREA.WATER || area === AREA.OUTSIDE || (area === AREA.OBJECT && distance > 12)) break;
          if (area !== AREA.WALK) continue;
          if (!best || distance + (offset === 0.5 ? 0 : 6) < best.cost) best = { edge, offset, distance, cost: distance + (offset === 0.5 ? 0 : 6), point, outward };
          break;
        }
      }
    });
    if (best) {
      place.entrance = { edge: best.edge, offset: best.offset };
      if (best.distance > 7) {
        const end = [0, 1].map((i) => round(best.point[i] + best.outward[i] * (best.distance + 6)));
        features.push({ id: newId(), kind: "corridor", shape: { type: "polyline", points: [best.point.map(round), end], thickness: PATH_WIDTH } });
      }
      continue;
    }
    // Nothing straight ahead: walk around the neighbours.
    let route = null;
    for (const edge of [2, 0, 1, 3]) {
      const { point, outward } = entranceOf(place.shape, { edge, offset: 0.5 });
      const out = [point[0] + outward[0] * 6, point[1] + outward[1] * 6];
      if (inPlace(...out, place)) continue;
      const path = pathToWalkway(out, plan, k, (x, y) => places.some((other) => insideBox(other.shape, x, y, 4)));
      if (path && (!route || path.length < route.path.length)) route = { edge, path, point };
    }
    place.entrance = { edge: route?.edge ?? 2, offset: 0.5 };
    if (route) {
      const points = simplifyOutline([route.point, ...route.path], 2).map((p) => p.map(round)).slice(0, 60);
      if (points.length > 1) features.push({ id: newId(), kind: "corridor", shape: { type: "polyline", points, thickness: PATH_WIDTH } });
    }
  }

  // 8. Trees and things in the way.
  const blocked = [];
  for (const thing of things.filter(({ look }) => look)) {
    if (places.some((other) => insideBox(other.shape, thing.x, thing.y, 2))) continue;
    const shape = { type: "rect", x: round(thing.x), y: round(thing.y), w: round(Math.max(thing.w, 8)), h: round(Math.max(thing.h, 8)), rotation: Math.round(thing.rotation) };
    const [halfW, halfH] = [shape.w / 2, shape.h / 2];
    if (shape.x - halfW < 0 || shape.y - halfH < 0 || shape.x + halfW > map.width || shape.y + halfH > map.height) continue;
    blocked.push({ id: newId(), kind: "obstacle", shape, look: thing.look });
  }
  features.push(...blocked, ...places);

  if (plan.separate) notes.push("Part of the walkways is not connected to the rest, so it was left out.");
  if (unnamed) notes.push(`${unnamed} ${unnamed === 1 ? "place has" : "places have"} no readable name. Select each one to name it.`);
  return {
    features,
    nav: { cellSize: 5, clearance: 4, movement: 8 },
    summary: {
      places: places.length,
      obstacles: blocked.filter(({ look }) => look === "barrier").length,
      trees: blocked.filter(({ look }) => look === "tree").length,
    },
    notes,
  };
};

