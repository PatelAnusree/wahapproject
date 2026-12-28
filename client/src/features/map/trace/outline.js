/** Outlines of pixel areas, and the simple shapes that fit them. No React and no canvas. */

/** Outer border of the area that contains `start` (its topmost, leftmost pixel), as corner points. */
export const traceOutline = (inside, start, width) => {
  const [x0, y0] = [start % width, Math.floor(start / width)];
  const STEP = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  // The pixels ahead of a corner, on the left and on the right, for each direction.
  const LEFT = [[0, -1], [0, 0], [-1, 0], [-1, -1]];
  const RIGHT = [[0, 0], [-1, 0], [-1, -1], [0, -1]];
  const points = [];
  let [x, y, direction] = [x0, y0, 0];
  do {
    let next = direction;
    if (!inside(x + RIGHT[direction][0], y + RIGHT[direction][1])) next = (direction + 1) % 4;
    else if (inside(x + LEFT[direction][0], y + LEFT[direction][1])) next = (direction + 3) % 4;
    if (next !== direction || !points.length) points.push([x, y]);
    direction = next;
    x += STEP[direction][0];
    y += STEP[direction][1];
  } while (x !== x0 || y !== y0);
  return points;
};

export const areaOf = (points) =>
  Math.abs(points.reduce((sum, [x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length];
    return sum + (x * ny - nx * y) / 2;
  }, 0));

const distance = ([px, py], [ax, ay], [bx, by]) => {
  const [dx, dy] = [bx - ax, by - ay];
  const squared = dx * dx + dy * dy;
  const t = squared ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / squared)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};

const simplifyLine = (points, tolerance) => {
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const parts = [[0, points.length - 1]];
  while (parts.length) {
    const [from, to] = parts.pop();
    let [worst, index] = [tolerance, -1];
    for (let i = from + 1; i < to; i += 1) {
      const d = distance(points[i], points[from], points[to]);
      if (d > worst) [worst, index] = [d, i];
    }
    if (index < 0) continue;
    keep[index] = 1;
    parts.push([from, index], [index, to]);
  }
  return points.filter((_, i) => keep[i]);
};

/** Fewer points for a closed outline, staying within `tolerance` of it. */
export const simplifyOutline = (points, tolerance) => {
  if (points.length < 4) return points;
  let far = 0;
  points.forEach(([x, y], i) => {
    const d = Math.hypot(x - points[0][0], y - points[0][1]);
    if (d > Math.hypot(points[far][0] - points[0][0], points[far][1] - points[0][1])) far = i;
  });
  return [
    ...simplifyLine(points.slice(0, far + 1), tolerance).slice(0, -1),
    ...simplifyLine([...points.slice(far), points[0]], tolerance).slice(0, -1),
  ];
};

export const hullOf = (points) => {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => {
    const line = [];
    for (const [x, y] of list) {
      for (;;) {
        const [a, b] = [line[line.length - 2], line[line.length - 1]];
        if (!a || (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) > 0) break;
        line.pop();
      }
      line.push([x, y]);
    }
    return line.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
};

/** Smallest rectangle around the points: { x, y, w, h, rotation }, by its centre. Nearly level ones are levelled. */
export const fitRectangle = (points) => {
  const hull = hullOf(points);
  const around = (angle) => {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const xs = hull.map(([x, y]) => x * cos + y * sin);
    const ys = hull.map(([x, y]) => y * cos - x * sin);
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const [mx, my] = [(left + right) / 2, (top + bottom) / 2];
    return { x: mx * cos - my * sin, y: mx * sin + my * cos, w: right - left, h: bottom - top, rotation: (angle * 180) / Math.PI };
  };
  const level = around(0);
  let best = level;
  hull.forEach(([x, y], i) => {
    const [nx, ny] = hull[(i + 1) % hull.length];
    let angle = Math.atan2(ny - y, nx - x) % (Math.PI / 2);
    if (angle > Math.PI / 4) angle -= Math.PI / 2;
    if (angle < -Math.PI / 4) angle += Math.PI / 2;
    if (Math.abs(angle) < 0.09) return;
    const box = around(angle);
    if (box.w * box.h < best.w * best.h) best = box;
  });
  // Round things fit equally well at any angle, so only turn when it clearly fits better.
  return best.w * best.h < level.w * level.h * 0.85 ? best : level;
};
