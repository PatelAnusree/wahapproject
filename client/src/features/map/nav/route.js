import { accessOf, cellCenter, isOpen } from "./grid";
import { findPath } from "./astar";

export const WALKING_SPEED = 1.2; // metres per second, an unhurried walk

const near = (a, b) => Math.abs(a - b) < 1e-6;
const samePoint = (a, b) => near(a[0], b[0]) && near(a[1], b[1]);
const lengthOf = ([ax, ay], [bx, by]) => Math.hypot(bx - ax, by - ay);

/** Keep only the corners of a line. */
const corners = (points) => {
  const result = [];
  for (const point of points) {
    const last = result[result.length - 1];
    if (last && samePoint(last, point)) continue;
    const before = result[result.length - 2];
    if (before) {
      const cross = (last[0] - before[0]) * (point[1] - last[1]) - (last[1] - before[1]) * (point[0] - last[0]);
      if (Math.abs(cross) < 1e-6) result.pop();
    }
    result.push(point);
  }
  return result;
};

/**
 * Line the start of a route up with its door. Cell centres are up to half a cell to the side
 * of the door; the shift stays inside the same row or column of cells.
 */
const alignToDoor = (points, door, cellSize) => {
  const [first, second, ...rest] = points;
  const axis = Math.abs(door[0] - first[0]) <= cellSize / 2 ? 0 : Math.abs(door[1] - first[1]) <= cellSize / 2 ? 1 : -1;
  if (axis === -1) return points;
  const shift = (point) => (axis === 0 ? [door[0], point[1]] : [point[0], door[1]]);
  if (!second) return [shift(first)];
  // Walking straight away from the door: move the whole first stretch, not just its start.
  return near(first[axis], second[axis]) ? [shift(first), shift(second), ...rest] : [shift(first), second, ...rest];
};

const ROOM = 4; // cells: how far from an edge people stop caring about it

/** A cost for cells beside an edge or obstacle, so routes keep to the middle of a walkway. */
const crowdingOf = (nav) => {
  if (nav.crowding) return nav.crowding;
  const { cells, cols, rows } = nav;
  const distance = new Uint8Array(cells.length).fill(255);
  let edge = [];
  cells.forEach((code, i) => {
    if (!isOpen(code)) {
      distance[i] = 0;
      edge.push(i);
    }
  });
  for (let step = 1; step <= ROOM && edge.length; step += 1) {
    const next = [];
    for (const cell of edge) {
      const col = cell % cols;
      for (const [near, valid] of [[cell - 1, col > 0], [cell + 1, col < cols - 1], [cell - cols, cell >= cols], [cell + cols, cell + cols < cols * rows]]) {
        if (valid && distance[near] === 255) {
          distance[near] = step;
          next.push(near);
        }
      }
    }
    edge = next;
  }
  nav.crowding = Float32Array.from(distance, (d) => (d > ROOM ? 0 : (ROOM + 1 - d) * 0.35));
  return nav.crowding;
};

/** Straighten the small steps of a diagonal route, without leaving the walkway. */
const smooth = (points, nav) => {
  const { cells, cols, cellSize } = nav;
  const clear = ([ax, ay], [bx, by]) => {
    const steps = Math.ceil(lengthOf([ax, ay], [bx, by]) / (cellSize / 4));
    for (let i = 0; i <= steps; i += 1) {
      const [x, y] = [ax + ((bx - ax) * i) / steps, ay + ((by - ay) * i) / steps];
      if (!isOpen(cells[Math.floor(y / cellSize) * cols + Math.floor(x / cellSize)])) return false;
    }
    return true;
  };
  const close = ([px, py], [ax, ay], [bx, by]) => {
    const length = lengthOf([ax, ay], [bx, by]) || 1;
    return Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / length <= cellSize * 0.8;
  };
  const isStraight = (from, to) =>
    points.slice(from + 1, to).every((point) => close(point, points[from], points[to])) && clear(points[from], points[to]);
  const result = [points[0]];
  for (let from = 0; from < points.length - 1; ) {
    let to = from + 1;
    while (to + 1 < points.length && isStraight(from, to + 1)) to += 1;
    result.push(points[to]);
    from = to;
  }
  return result;
};

/**
 * Route between the entrances of two places.
 * Returns { found: true, points, length, meters, seconds } or { found: false, reason }.
 * meters and seconds are null until the map has a real-world scale.
 */
export const buildRoute = (nav, fromId, toId, metersPerUnit) => {
  if (fromId === toId) return { found: false, reason: "same" };
  const from = accessOf(nav, fromId);
  const to = accessOf(nav, toId);
  if (!from || !to) return { found: false, reason: "no-access" };
  const free = nav.movement === 8;
  const path = findPath(free ? { ...nav, crowding: crowdingOf(nav) } : nav, from.cell, to.cell);
  if (!path) return { found: false, reason: "unreachable" };

  const centers = path.map((cell) => cellCenter(nav, cell));
  let points = free ? smooth(centers, nav) : corners(centers);
  points = alignToDoor(points, from.point, nav.cellSize);
  points = alignToDoor([...points].reverse(), to.point, nav.cellSize).reverse();
  points = corners([from.point, ...points, to.point]);

  const length = points.slice(1).reduce((sum, point, i) => sum + lengthOf(points[i], point), 0);
  const meters = metersPerUnit ? length * metersPerUnit : null;
  return { found: true, points, length, meters, seconds: meters === null ? null : meters / WALKING_SPEED };
};

export const ROUTE_PROBLEMS = {
  same: "Choose two different places.",
  "no-access": "The entrance of one of these places is not connected to a corridor.",
  unreachable: "There is no way to walk between these places.",
};
