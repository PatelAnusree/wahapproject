/**
 * An illustrated map for events that only have a list of places and no floor plan.
 * The event's type decides the shape of the venue, and every place goes to the spot closest to
 * where the organizer put it. Built on request and never stored, so it follows the list.
 */
const { LAYOUTS, suitedTo } = require("./venueLayouts");
const validateMap = require("./validateMap");
const { STALL_TYPES } = require("../../models/stall");

const PATH = 24;
const NAV = { cellSize: 5, clearance: 4, movement: 8 };
const isGate = ({ type }) => type === "entry" || type === "exit";
const hashOf = (text) => [...String(text)].reduce((hash, c) => (hash * 31 + c.charCodeAt(0)) >>> 0, 7);
const round = (n) => Math.round(n * 10) / 10;

/** The layout seen in a mirror, left to right. */
const mirror = (layout) => {
  const flip = ([x, y]) => [layout.width - x, y];
  const slot = (s) => s && { ...s, x: layout.width - s.x, edge: { 1: 3, 3: 1 }[s.edge] ?? s.edge, path: s.path?.map(flip) };
  return {
    ...layout,
    base: layout.base.map((feature) => ({ ...feature, shape: { ...feature.shape, points: feature.shape.points.map(flip) } })),
    slots: layout.slots.map(slot), gateSlots: layout.gateSlots.map(slot), stageSlot: slot(layout.stageSlot),
  };
};

/** Pairs each stall with a slot so that together they move as little as possible. */
const assign = (stalls, slots, { width, height }) => {
  const cost = (stall, slot) => (stall ? ((Number(stall.x) || 0) / 100 - slot.x / width) ** 2 + ((Number(stall.y) || 0) / 100 - slot.y / height) ** 2 : 0);
  const chosen = slots.map((_, i) => stalls[i] || null);
  for (let improved = true, round = 0; improved && round < 50; round += 1) {
    improved = false;
    for (let a = 0; a < slots.length; a += 1) {
      for (let b = a + 1; b < slots.length; b += 1) {
        const gain = cost(chosen[a], slots[a]) + cost(chosen[b], slots[b]) - cost(chosen[a], slots[b]) - cost(chosen[b], slots[a]);
        if (gain > 1e-9) {
          [chosen[a], chosen[b]] = [chosen[b], chosen[a]];
          improved = true;
        }
      }
    }
  }
  const pairs = slots.map((slot, i) => ({ slot, stall: chosen[i] })).filter(({ stall }) => stall);
  return { pairs, cost: pairs.reduce((sum, { stall, slot }) => sum + cost(stall, slot), 0) };
};

const touching = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 6 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + 6;

/** Fill one layout. Null when it has too little room. */
const fill = (layout, { gates, stage, others }) => {
  if (!layout || gates.length > layout.gateSlots.length) return null;
  const atGates = assign(gates, layout.gateSlots, layout);
  const taken = atGates.pairs.map(({ slot }) => slot);
  const free = layout.slots.filter((slot) => !taken.some((gate) => touching(slot, gate)));
  if (others.length > free.length) return null;
  const rest = assign(others, free, layout);
  const pairs = [...atGates.pairs, ...rest.pairs, ...(stage ? [{ stall: stage, slot: layout.stageSlot }] : [])];
  return { layout, pairs, cost: atGates.cost + rest.cost + (stage ? assign([stage], [layout.stageSlot], layout).cost : 0) };
};

const toGeometry = ({ layout, pairs }) => {
  const points = (list) => list.map((point) => point.map(round));
  const base = layout.base.map((feature, i) => ({ id: `base-${i}`, ...feature, shape: { ...feature.shape, points: points(feature.shape.points) } }));
  const paths = [];
  const places = pairs.map(({ stall, slot }) => {
    const id = String(stall._id);
    const gate = isGate(stall);
    // People walk through a gate, so its path starts in the middle instead of at a door.
    const path = slot.path && (gate ? [[slot.x, slot.y], ...slot.path.slice(1)] : slot.path);
    if (path) paths.push({ id: `path-${id}`, kind: "corridor", shape: { type: "polyline", points: points(path), thickness: gate ? PATH * 1.6 : PATH } });
    return {
      id, kind: "place", label: stall.name || "", stallId: id, placeType: STALL_TYPES.includes(stall.type) ? stall.type : "other",
      shape: { type: "rect", x: round(slot.x), y: round(slot.y), w: slot.w, h: slot.h, rotation: 0 },
      entrance: gate ? null : { edge: slot.edge, offset: 0.5 },
    };
  });
  // Paths go under the ground shapes that lie on top of the walkways, such as a pond.
  return { schemaVersion: 1, width: layout.width, height: layout.height, metersPerUnit: null, nav: NAV, features: [...paths, ...base, ...places] };
};

const UNUSABLE = new Set(["OVERLAP", "OUTSIDE_MAP", "NOT_CONNECTED", "UNREACHABLE", "CROSSES_ITSELF"]);

/** Returns { geometry, nav, layout }, or null when there are no places. */
const buildMarkerMap = (stalls, event = {}) => {
  if (!stalls.length) return null;
  const gates = [...stalls.filter(({ type }) => type === "entry").slice(0, 1), ...stalls.filter(({ type }) => type === "exit").slice(0, 1)];
  const stage = stalls.find(({ type }) => type === "stage");
  const others = stalls.filter((stall) => stall !== stage && !gates.includes(stall));

  const suited = suitedTo(event.type);
  const turn = hashOf(event._id || "") % suited.length;
  const order = [...suited.slice(turn), ...suited.slice(0, turn), "street"];
  for (const name of order) {
    const layout = LAYOUTS[name]({ count: others.length, stage: Boolean(stage) });
    const options = layout ? [layout, mirror(layout)].map((l) => fill(l, { gates, stage, others })).filter(Boolean) : [];
    if (!options.length) continue;
    const geometry = toGeometry(options.sort((a, b) => a.cost - b.cost)[0]);
    const { errors, grid } = validateMap(geometry);
    if (name !== "street" && errors.some(({ code }) => UNUSABLE.has(code))) continue;
    const { cells, ...nav } = grid;
    return { geometry, nav: { ...nav, cells: Buffer.from(cells) }, layout: name };
  }
  return null;
};

module.exports = { buildMarkerMap };
