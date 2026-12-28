import { isOpen } from "./grid";

// Right, down, left, up, then the diagonals between them.
const STEPS = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
// Far smaller than any difference in length, so it only decides between equally short routes.
const TURN_COST = 1e-7;
// With `crowding` a slightly longer route with fewer bends is better.
const BEND_COST = 0.8;

/** Smallest-first queue of (priority, value) pairs. */
class Queue {
  keys = [];
  values = [];

  push(key, value) {
    const { keys, values } = this;
    let i = keys.length;
    keys.push(key);
    values.push(value);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (keys[parent] <= key) break;
      keys[i] = keys[parent];
      values[i] = values[parent];
      i = parent;
    }
    keys[i] = key;
    values[i] = value;
  }

  pop() {
    const { keys, values } = this;
    const top = values[0];
    const key = keys.pop();
    const value = values.pop();
    const size = keys.length;
    if (size) {
      let i = 0;
      for (;;) {
        let child = 2 * i + 1;
        if (child >= size) break;
        if (child + 1 < size && keys[child + 1] < keys[child]) child += 1;
        if (keys[child] >= key) break;
        keys[i] = keys[child];
        values[i] = values[child];
        i = child;
      }
      keys[i] = key;
      values[i] = value;
    }
    return top;
  }

  get size() {
    return this.keys.length;
  }
}

/**
 * A*: the shortest route between two cells, and the one with fewest turns among equals.
 * Uses Manhattan distance for four-way movement and octile distance for eight-way.
 * `crowding` optionally adds a cost per cell, to keep routes off the edges.
 * Returns the cells from start to goal, or null when there is no way through.
 */
export const findPath = ({ cells, cols, rows, movement, crowding }, start, goal) => {
  const valid = (cell) => Number.isInteger(cell) && cell >= 0 && cell < cells.length && isOpen(cells[cell]);
  if (!valid(start) || !valid(goal)) return null;
  if (start === goal) return [start];

  const directions = movement === 8 ? 8 : 4;
  const turnCost = crowding ? BEND_COST : TURN_COST;
  const [goalCol, goalRow] = [goal % cols, Math.floor(goal / cols)];
  const estimate = (col, row) => {
    const [dx, dy] = [Math.abs(col - goalCol), Math.abs(row - goalRow)];
    return directions === 4 ? dx + dy : Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
  };
  const open = (col, row) => col >= 0 && row >= 0 && col < cols && row < rows && isOpen(cells[row * cols + col]);

  // A state is a cell plus the direction it was entered from, so turns can be counted.
  const cost = new Float64Array(cells.length * directions).fill(Infinity);
  const previous = new Int32Array(cells.length * directions).fill(-1);
  const done = new Uint8Array(cells.length * directions);
  const queue = new Queue();
  for (let d = 0; d < directions; d += 1) {
    cost[start * directions + d] = 0;
    queue.push(0, start * directions + d);
  }

  while (queue.size) {
    const state = queue.pop();
    if (done[state]) continue;
    done[state] = 1;
    const direction = state % directions;
    const cell = (state - direction) / directions;
    if (cell === goal) {
      const path = [];
      for (let s = state; s >= 0; s = previous[s]) path.push(Math.floor(s / directions));
      return path.reverse();
    }

    const col = cell % cols;
    const row = (cell - col) / cols;
    for (let d = 0; d < directions; d += 1) {
      const [dx, dy] = STEPS[d];
      if (!open(col + dx, row + dy)) continue;
      // A diagonal step needs both sides free, so it never cuts a corner.
      if (d >= 4 && !(open(col + dx, row) && open(col, row + dy))) continue;
      const next = ((row + dy) * cols + col + dx) * directions + d;
      const nextCell = (row + dy) * cols + col + dx;
      const total = cost[state] + (d >= 4 ? Math.SQRT2 : 1) * (1 + (crowding ? crowding[nextCell] : 0)) + (d === direction ? 0 : turnCost);
      if (total < cost[next]) {
        cost[next] = total;
        previous[next] = state;
        queue.push(total + estimate(col + dx, row + dy), next);
      }
    }
  }
  return null;
};
