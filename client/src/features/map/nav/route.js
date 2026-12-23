import { accessOf, cellCenter } from "./grid";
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
  const path = findPath(nav, from.cell, to.cell);
  if (!path) return { found: false, reason: "unreachable" };

  let points = corners(path.map((cell) => cellCenter(nav, cell)));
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
