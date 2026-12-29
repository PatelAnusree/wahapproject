/**
 * An illustrated map for events that only have markers from the older editor.
 * Built on request and never stored, so it follows the markers until a floor plan is published.
 */
const { buildGrid } = require("./navGrid");
const { STALL_TYPES } = require("../../models/stall");

const SIZE = 1000;
const CELL = SIZE / 4; // The older editor has four rows and columns of blocks.
const PATH = 40;
const LINES = [24, CELL, CELL * 2, CELL * 3, SIZE - 24]; // middles of the walkways between the blocks
const PATHS = LINES.flatMap((at, i) => [
  { id: `row-${i}`, points: [[LINES[0], at], [LINES[4], at]] },
  { id: `col-${i}`, points: [[at, LINES[0]], [at, LINES[4]]] },
]);
const corridor = (id, points, thickness) => ({ id, kind: "corridor", shape: { type: "polyline", points, thickness } });

const blockOf = (percent) => Math.min(3, Math.max(0, Math.floor((Number(percent) || 0) / 25)));

/** Up to four places share a block. The upper ones open onto the walkway above, the others onto the one below. */
const slotsFor = (count) => {
  if (count === 1) return [{ dx: 0, dy: 0, w: 130, h: 120, up: false }];
  if (count === 2) return [-1, 1].map((side) => ({ dx: side * 46, dy: 0, w: 82, h: 90, up: false }));
  return [-1, 1].flatMap((row) => [-1, 1].map((side) => ({ dx: side * 46, dy: row * 44, w: 82, h: 76, up: row < 0 })));
};

/** Returns { geometry, nav }, or null when the markers do not fit this layout. */
const buildMarkerMap = (stalls) => {
  const blocks = new Map();
  for (const stall of stalls) {
    const key = blockOf(stall.y) * 4 + blockOf(stall.x);
    blocks.set(key, [...(blocks.get(key) || []), stall]);
  }
  if (!stalls.length || [...blocks.values()].some((group) => group.length > 4)) return null;

  const doors = [];
  const places = [];
  for (const [key, group] of blocks) {
    const [row, col] = [Math.floor(key / 4), key % 4];
    const middle = (i) => (LINES[i] + LINES[i + 1]) / 2;
    const slots = slotsFor(group.length);
    // Kept in the order they were on the old map: top to bottom, then left to right.
    [...group].sort((a, b) => a.y - b.y || a.x - b.x).forEach((stall, i) => {
      const { dx, dy, w, h, up } = slots[i];
      const [x, y, id] = [middle(col) + dx, middle(row) + dy, String(stall._id)];
      const gate = stall.type === "entry" || stall.type === "exit";
      places.push({
        id, kind: "place", label: stall.name || "", stallId: id,
        placeType: STALL_TYPES.includes(stall.type) ? stall.type : "other",
        shape: { type: "rect", x, y, w, h, rotation: 0 },
        entrance: gate ? null : { edge: up ? 0 : 2, offset: 0.5 },
      });
      const from = gate ? y : y + (up ? -h : h) / 2;
      doors.push(corridor(`door-${id}`, [[x, from], [x, LINES[up ? row : row + 1]]], 24));
    });
  }
  const geometry = {
    schemaVersion: 1, width: SIZE, height: SIZE, metersPerUnit: null, nav: { cellSize: 5, clearance: 4, movement: 8 },
    features: [...PATHS.map(({ id, points }) => corridor(id, points, PATH)), ...doors, ...places],
  };
  const { cells, ...nav } = buildGrid(geometry);
  return { geometry, nav: { ...nav, cells: Buffer.from(cells) } };
};

module.exports = { buildMarkerMap };
