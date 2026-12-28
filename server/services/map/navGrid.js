/**
 * Turns a map into a grid of cells for route finding. See MAP_ENHANCEMENT_PLAN.md, section 9.
 * The client reads these codes in client/src/features/map/nav/grid.js.
 */
const { entranceOf, prepareShape, shapeCenter } = require("./geometry");

const BUILDER_VERSION = 2;
const CELL = { OUTSIDE: 0, WALKABLE: 1, OBSTACLE: 2, RESTRICTED: 3, PLACE: 4, CLEARANCE: 5, GATE: 6 };
const NAV_DEFAULTS = { cellSize: 5, clearance: 4, movement: 4 };

const isGate = (feature) => feature.placeType === "entry" || feature.placeType === "exit";
const isOpen = (code) => code === CELL.WALKABLE || code === CELL.GATE;

const buildGrid = ({ width, height, features, nav }) => {
  const { cellSize, clearance, movement } = { ...NAV_DEFAULTS, ...nav };
  const cols = Math.max(1, Math.ceil(width / cellSize - 1e-9));
  const rows = Math.max(1, Math.ceil(height / cellSize - 1e-9));
  const cells = new Uint8Array(cols * rows);
  const near = new Uint8Array(cols * rows);
  const middle = (index) => (index + 0.5) * cellSize;

  // Slightly smaller than the cell, so a shape that only shares its border does not block it.
  const cellBox = (col, row) => {
    const inset = cellSize * 0.01;
    return {
      left: col * cellSize + inset, right: (col + 1) * cellSize - inset,
      top: row * cellSize + inset, bottom: (row + 1) * cellSize - inset,
    };
  };

  const eachCell = ({ left, top, right, bottom }, margin, visit) => {
    const clamp = (value, max) => Math.min(Math.max(value, 0), max);
    const toCol = clamp(Math.floor((right + margin) / cellSize), cols - 1);
    const toRow = clamp(Math.floor((bottom + margin) / cellSize), rows - 1);
    for (let row = clamp(Math.floor((top - margin) / cellSize), rows - 1); row <= toRow; row += 1) {
      for (let col = clamp(Math.floor((left - margin) / cellSize), cols - 1); col <= toCol; col += 1) {
        visit(row * cols + col, col, row);
      }
    }
  };

  const prepared = features.map((feature) => ({ feature, shape: prepareShape(feature.shape) }));
  const open = (test, codeOf) => {
    for (const { feature, shape } of prepared.filter(({ feature: f }) => test(f))) {
      eachCell(shape.bounds, 0, (index, col, row) => {
        if (shape.contains(middle(col), middle(row))) cells[index] = codeOf(feature);
      });
    }
  };
  // In drawing order: an island of grass closes the walkway under it, and a path drawn later crosses the grass.
  open((feature) => feature.kind === "corridor" || feature.kind === "ground", ({ kind }) => (kind === "corridor" ? CELL.WALKABLE : CELL.OUTSIDE));
  open((feature) => feature.kind === "place" && isGate(feature), () => CELL.GATE);

  const block = (test, code) => {
    for (const { shape } of prepared.filter(({ feature }) => test(feature))) {
      eachCell(shape.bounds, clearance, (index, col, row) => {
        if (shape.touchesBox(cellBox(col, row))) cells[index] = code;
        else if (shape.distanceTo(middle(col), middle(row)) < clearance) near[index] = 1;
      });
    }
  };
  block((feature) => feature.kind === "place" && !isGate(feature), CELL.PLACE);
  block((feature) => feature.kind === "restricted", CELL.RESTRICTED);
  block((feature) => feature.kind === "wall" || feature.kind === "obstacle", CELL.OBSTACLE);
  for (let i = 0; i < cells.length; i += 1) if (near[i] && cells[i] === CELL.WALKABLE) cells[i] = CELL.CLEARANCE;

  const cellAt = ([x, y]) => {
    const [col, row] = [Math.floor(x / cellSize), Math.floor(y / cellSize)];
    return col >= 0 && row >= 0 && col < cols && row < rows ? row * cols + col : -1;
  };

  /** Step out of the door until open floor is reached, without passing through anything else. */
  const cellOutsideDoor = (feature, shape) => {
    const { point, outward } = entranceOf(feature.shape, feature.entrance);
    const step = cellSize / 4;
    const limit = clearance + cellSize * 3;
    for (let distance = step; distance <= limit; distance += step) {
      const cell = cellAt([point[0] + outward[0] * distance, point[1] + outward[1] * distance]);
      if (cell === -1) return null;
      if (isOpen(cells[cell])) return { cell, point };
      const isOwn = shape.touchesBox(cellBox(cell % cols, Math.floor(cell / cols)));
      if (cells[cell] >= CELL.OBSTACLE && cells[cell] <= CELL.PLACE && !isOwn) return null;
    }
    return null;
  };

  const gateCell = (shape, center) => {
    let best = null;
    eachCell(shape.bounds, 0, (index, col, row) => {
      if (cells[index] !== CELL.GATE || !shape.contains(middle(col), middle(row))) return;
      const distance = Math.hypot(middle(col) - center[0], middle(row) - center[1]);
      if (!best || distance < best.distance) best = { cell: index, distance };
    });
    return best && { cell: best.cell, point: center };
  };

  const access = [];
  for (const { feature, shape } of prepared) {
    if (feature.kind !== "place") continue;
    const found = isGate(feature)
      ? gateCell(shape, shapeCenter(feature.shape))
      : feature.entrance && cellOutsideDoor(feature, shape);
    if (found) access.push({ featureId: feature.id, stallId: feature.stallId || null, cell: found.cell, point: found.point });
  }

  return { cols, rows, cellSize, clearance, movement, builderVersion: BUILDER_VERSION, cells, access };
};

/**
 * Number each separate open area, starting at 1. Diagonal steps never cut corners,
 * so areas are the same for four- and eight-way movement.
 */
const labelAreas = ({ cells, cols, rows }) => {
  const labels = new Int32Array(cells.length);
  const sizes = [0];
  const queue = new Int32Array(cells.length);
  for (let start = 0; start < cells.length; start += 1) {
    if (labels[start] || !isOpen(cells[start])) continue;
    const label = sizes.length;
    let [head, tail] = [0, 1];
    queue[0] = start;
    labels[start] = label;
    while (head < tail) {
      const cell = queue[head++];
      const col = cell % cols;
      const row = (cell - col) / cols;
      const visit = (next, valid) => {
        if (valid && !labels[next] && isOpen(cells[next])) {
          labels[next] = label;
          queue[tail++] = next;
        }
      };
      visit(cell - 1, col > 0);
      visit(cell + 1, col < cols - 1);
      visit(cell - cols, row > 0);
      visit(cell + cols, row < rows - 1);
    }
    sizes.push(tail);
  }
  return { labels, sizes };
};

module.exports = { CELL, NAV_DEFAULTS, buildGrid, isGate, labelAreas };
