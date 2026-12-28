/**
 * Shape maths in map units (x right, y down), used to check and publish maps.
 * The editor has the same overlap rules in client/src/features/map/shared/geometry.js;
 * test/nav.test.js checks that both give the same answers.
 */
const TOUCH = 0.01; // Shapes closer than this are touching, not overlapping.

const shapePoints = (shape) => {
  if (shape.type !== "rect") return shape.points;
  const { x, y, w, h, rotation } = shape;
  const angle = (rotation * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  // Sides run top, right, bottom, left.
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([dx, dy]) => [
    x + dx * cos - dy * sin,
    y + dx * sin + dy * cos,
  ]);
};

const boundsOf = (points) => {
  const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (const [x, y] of points) {
    box.left = Math.min(box.left, x);
    box.top = Math.min(box.top, y);
    box.right = Math.max(box.right, x);
    box.bottom = Math.max(box.bottom, y);
  }
  return box;
};

const shapeCenter = (shape) => {
  if (shape.type === "rect") return [shape.x, shape.y];
  const { left, top, right, bottom } = boundsOf(shape.points);
  return [(left + right) / 2, (top + bottom) / 2];
};

const closedEdges = (points) => points.map((point, i) => [point, points[(i + 1) % points.length]]);
const openEdges = (points) => points.slice(1).map((point, i) => [points[i], point]);

const distanceToSegment = (px, py, [[ax, ay], [bx, by]]) => {
  const [dx, dy] = [bx - ax, by - ay];
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / lengthSquared)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};

const isInside = (px, py, edges) => {
  let inside = false;
  for (const [[ax, ay], [bx, by]] of edges) {
    if ((ay > py) !== (by > py) && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
};

const isOnOutline = (px, py, edges) => edges.some((edge) => distanceToSegment(px, py, edge) <= TOUCH);
const isStrictlyInside = (px, py, edges) => !isOnOutline(px, py, edges) && isInside(px, py, edges);

const outlineEnters = (a, b) =>
  a.some(([[ax, ay], [bx, by]]) => {
    const [dx, dy] = [bx - ax, by - ay];
    const lengthSquared = dx * dx + dy * dy;
    const positions = [0, 1];
    for (const [[cx, cy], [ex, ey]] of b) {
      const cross = dx * (ey - cy) - dy * (ex - cx);
      if (Math.abs(cross) > 1e-9) positions.push(((cx - ax) * (ey - cy) - (cy - ay) * (ex - cx)) / cross);
      if (lengthSquared) positions.push(((cx - ax) * dx + (cy - ay) * dy) / lengthSquared);
    }
    const sorted = positions.filter((t) => t >= 0 && t <= 1).sort((m, n) => m - n);
    return sorted.some((t, i) => {
      if (i === 0) return false;
      const middle = (t + sorted[i - 1]) / 2;
      return isStrictlyInside(ax + dx * middle, ay + dy * middle, b);
    });
  });

const polygonsOverlap = (a, b) => {
  const [boxA, boxB] = [boundsOf(a), boundsOf(b)];
  if (
    boxA.right <= boxB.left + TOUCH || boxB.right <= boxA.left + TOUCH ||
    boxA.bottom <= boxB.top + TOUCH || boxB.bottom <= boxA.top + TOUCH
  ) {
    return false;
  }
  const [edgesA, edgesB] = [closedEdges(a), closedEdges(b)];
  if (outlineEnters(edgesA, edgesB) || outlineEnters(edgesB, edgesA)) return true;
  return a.every(([x, y]) => isOnOutline(x, y, edgesB)) && b.every(([x, y]) => isOnOutline(x, y, edgesA));
};

const crossesItself = (points) => {
  const edges = closedEdges(points);
  const side = ([ax, ay], [bx, by], [px, py]) => Math.sign((bx - ax) * (py - ay) - (by - ay) * (px - ax));
  return edges.some(([a, b], i) =>
    edges.some(([c, d], j) => {
      if (j <= i + 1 || (i === 0 && j === edges.length - 1)) return false;
      // Two sides on the same line but apart, as around a row of rooms, do not cross.
      const apart = [0, 1].some((n) => Math.max(a[n], b[n]) < Math.min(c[n], d[n]) || Math.max(c[n], d[n]) < Math.min(a[n], b[n]));
      return !apart && side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0;
    })
  );
};

const signedArea = (points) =>
  closedEdges(points).reduce((sum, [[ax, ay], [bx, by]]) => sum + (ax * by - bx * ay) / 2, 0);

/** Door position and the direction pointing out of the shape. */
const entranceOf = (shape, { edge, offset }) => {
  const points = shapePoints(shape);
  const [[ax, ay], [bx, by]] = closedEdges(points)[edge];
  const length = Math.hypot(bx - ax, by - ay) || 1;
  const direction = signedArea(points) >= 0 ? 1 : -1;
  return {
    point: [ax + (bx - ax) * offset, ay + (by - ay) * offset],
    outward: [(direction * (by - ay)) / length, (-direction * (bx - ax)) / length],
  };
};

/** Does a segment pass through the box? (Liang-Barsky clipping) */
const segmentMeetsBox = ([[ax, ay], [bx, by]], box) => {
  let [from, to] = [0, 1];
  const [dx, dy] = [bx - ax, by - ay];
  for (const [p, q] of [[-dx, ax - box.left], [dx, box.right - ax], [-dy, ay - box.top], [dy, box.bottom - ay]]) {
    if (p === 0) {
      if (q < 0) return false;
    } else if (p < 0) {
      from = Math.max(from, q / p);
    } else {
      to = Math.min(to, q / p);
    }
  }
  return from <= to;
};

const segmentToBoxDistance = (segment, box) => {
  if (segmentMeetsBox(segment, box)) return 0;
  const corners = [[box.left, box.top], [box.right, box.top], [box.right, box.bottom], [box.left, box.bottom]];
  const fromCorners = corners.map(([x, y]) => distanceToSegment(x, y, segment));
  const fromEnds = segment.map(([x, y]) =>
    Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom))
  );
  return Math.min(...fromCorners, ...fromEnds);
};

/** A shape prepared for many "is this cell covered?" questions. */
const prepareShape = (shape) => {
  const points = shapePoints(shape);
  const isLine = shape.type === "polyline";
  const edges = isLine ? openEdges(points) : closedEdges(points);
  const half = isLine ? shape.thickness / 2 : 0;
  const box = boundsOf(points);
  const distanceTo = (x, y) => {
    if (!isLine && isInside(x, y, edges)) return 0;
    return Math.max(0, Math.min(...edges.map((edge) => distanceToSegment(x, y, edge))) - half);
  };
  return {
    points,
    bounds: { left: box.left - half, top: box.top - half, right: box.right + half, bottom: box.bottom + half },
    distanceTo,
    contains: (x, y) => distanceTo(x, y) === 0,
    touchesBox: (cell) =>
      (!isLine && isInside((cell.left + cell.right) / 2, (cell.top + cell.bottom) / 2, edges)) ||
      edges.some((edge) => (isLine ? segmentToBoxDistance(edge, cell) < half : segmentMeetsBox(edge, cell))),
  };
};

module.exports = {
  boundsOf, crossesItself, entranceOf, polygonsOverlap, prepareShape, shapeCenter, shapePoints,
};
