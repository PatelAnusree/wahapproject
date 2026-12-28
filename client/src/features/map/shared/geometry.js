/**
 * Shape maths in map units: x to the right, y down. No React and no Leaflet.
 * Rectangles are stored by centre, size and rotation in degrees.
 */
const TOUCH = 0.01; // Shapes closer than this are touching, not overlapping.

const round = (n) => Math.round(n * 1000) / 1000;
const toRadians = (degrees) => (degrees * Math.PI) / 180;

const rotateAround = ([x, y], [cx, cy], degrees) => {
  const angle = toRadians(degrees);
  const [dx, dy] = [x - cx, y - cy];
  return [
    round(cx + dx * Math.cos(angle) - dy * Math.sin(angle)),
    round(cy + dx * Math.sin(angle) + dy * Math.cos(angle)),
  ];
};

/** Outline points. A rectangle's sides run top, right, bottom, left. */
export const shapePoints = (shape) => {
  if (shape.type !== "rect") return shape.points;
  const { x, y, w, h, rotation } = shape;
  return [
    [x - w / 2, y - h / 2],
    [x + w / 2, y - h / 2],
    [x + w / 2, y + h / 2],
    [x - w / 2, y + h / 2],
  ].map((point) => rotateAround(point, [x, y], rotation));
};

export const boundsOf = (points) => {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
};

export const shapeBounds = (shape) => boundsOf(shapePoints(shape));

export const shapeCenter = (shape) => {
  if (shape.type === "rect") return [shape.x, shape.y];
  const { left, top, right, bottom } = shapeBounds(shape);
  return [round((left + right) / 2), round((top + bottom) / 2)];
};

const signedArea = (points) =>
  points.reduce((sum, [x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length];
    return sum + (x * ny - nx * y) / 2;
  }, 0);

export const polygonArea = (points) => Math.abs(signedArea(points));

const edgesOf = (points) => points.map((point, i) => [point, points[(i + 1) % points.length]]);

const distanceToSegment = ([px, py], [[ax, ay], [bx, by]]) => {
  const [dx, dy] = [bx - ax, by - ay];
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / lengthSquared)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};

const isOnOutline = (point, points) => edgesOf(points).some((edge) => distanceToSegment(point, edge) <= TOUCH);

const isStrictlyInside = (point, points) => {
  if (isOnOutline(point, points)) return false;
  const [px, py] = point;
  let inside = false;
  for (const [[ax, ay], [bx, by]] of edgesOf(points)) {
    if ((ay > py) !== (by > py) && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
};

/** Positions (0-1) along an edge where it meets another polygon's outline. */
const meetingPositions = ([[ax, ay], [bx, by]], points) => {
  const [dx, dy] = [bx - ax, by - ay];
  const lengthSquared = dx * dx + dy * dy;
  const positions = [0, 1];
  for (const [[cx, cy], [ex, ey]] of edgesOf(points)) {
    const cross = dx * (ey - cy) - dy * (ex - cx);
    if (Math.abs(cross) > 1e-9) {
      positions.push(((cx - ax) * (ey - cy) - (cy - ay) * (ex - cx)) / cross);
    }
    if (lengthSquared) positions.push(((cx - ax) * dx + (cy - ay) * dy) / lengthSquared);
  }
  return positions.filter((t) => t >= 0 && t <= 1).sort((a, b) => a - b);
};

/** Does any stretch of `a`'s outline run through the inside of `b`? */
const outlineEnters = (a, b) =>
  edgesOf(a).some((edge) => {
    const [[ax, ay], [bx, by]] = edge;
    const positions = meetingPositions(edge, b);
    return positions.some((t, i) => {
      if (i === 0) return false;
      const middle = (t + positions[i - 1]) / 2;
      return isStrictlyInside([ax + (bx - ax) * middle, ay + (by - ay) * middle], b);
    });
  });

/** True when two areas share space. Sharing only an edge or a corner does not count. */
export const polygonsOverlap = (a, b) => {
  const [boxA, boxB] = [boundsOf(a), boundsOf(b)];
  if (
    boxA.right <= boxB.left + TOUCH || boxB.right <= boxA.left + TOUCH ||
    boxA.bottom <= boxB.top + TOUCH || boxB.bottom <= boxA.top + TOUCH
  ) {
    return false;
  }
  if (outlineEnters(a, b) || outlineEnters(b, a)) return true;
  // Otherwise they overlap only if they are the same shape.
  return a.every((point) => isOnOutline(point, b)) && b.every((point) => isOnOutline(point, a));
};

/** True when an outline crosses itself, as in a bow-tie. */
export const crossesItself = (points) => {
  const edges = edgesOf(points);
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

export const moveShape = (shape, dx, dy) =>
  shape.type === "rect"
    ? { ...shape, x: round(shape.x + dx), y: round(shape.y + dy) }
    : { ...shape, points: shape.points.map(([x, y]) => [round(x + dx), round(y + dy)]) };

const normalizeDegrees = (degrees) => ((Math.round(degrees) % 360) + 360) % 360;

export const rotateShape = (shape, degrees) =>
  shape.type === "rect"
    ? { ...shape, rotation: normalizeDegrees(shape.rotation + degrees) }
    : { ...shape, points: shape.points.map((point) => rotateAround(point, shapeCenter(shape), degrees)) };

/** Rotation that points a rectangle's top at `target`. Sticks to multiples of 45 degrees. */
export const rotationTowards = (shape, [px, py]) => {
  const angle = (Math.atan2(py - shape.y, px - shape.x) * 180) / Math.PI + 90;
  const nearest = Math.round(angle / 45) * 45;
  return normalizeDegrees(Math.abs(angle - nearest) <= 4 ? nearest : angle);
};

export const MIN_SIZE = 10;

/**
 * Drag one handle of a rectangle, keeping the opposite side still.
 * `sx` and `sy` are -1, 0 or 1: which side of the centre the handle is on.
 */
export const resizeRect = (shape, sx, sy, target) => {
  const { x, y, w, h, rotation } = shape;
  const anchor = rotateAround([x - (sx * w) / 2, y - (sy * h) / 2], [x, y], rotation);
  const [localX, localY] = rotateAround(target, anchor, -rotation);
  const width = sx ? Math.max(MIN_SIZE, round((localX - anchor[0]) * sx)) : w;
  const height = sy ? Math.max(MIN_SIZE, round((localY - anchor[1]) * sy)) : h;
  const center = rotateAround([anchor[0] + (sx * width) / 2, anchor[1] + (sy * height) / 2], anchor, rotation);
  return { ...shape, x: center[0], y: center[1], w: width, h: height };
};

export const rectBetween = ([ax, ay], [bx, by]) => ({
  type: "rect",
  x: round((ax + bx) / 2),
  y: round((ay + by) / 2),
  w: round(Math.abs(bx - ax)),
  h: round(Math.abs(by - ay)),
  rotation: 0,
});

/** Door position and the direction pointing out of the shape. */
export const entranceOf = (shape, entrance) => {
  const points = shapePoints(shape);
  const [[ax, ay], [bx, by]] = edgesOf(points)[entrance.edge];
  const length = Math.hypot(bx - ax, by - ay) || 1;
  const direction = signedArea(points) >= 0 ? 1 : -1;
  return {
    point: [ax + (bx - ax) * entrance.offset, ay + (by - ay) * entrance.offset],
    outward: [(direction * (by - ay)) / length, (-direction * (bx - ax)) / length],
    length,
  };
};

const SAMPLES = 16;

/** Where a label fits: the roomiest spot inside the shape, and the space around it. */
export const labelBox = (shape) => {
  if (shape.type === "rect") {
    const angle = toRadians(shape.rotation);
    const [cos, sin] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))];
    // Text stays level, so use the largest level box with the shape's proportions.
    const fit = Math.min(shape.w / (shape.w * cos + shape.h * sin), shape.h / (shape.w * sin + shape.h * cos));
    return { x: shape.x, y: shape.y, width: shape.w * fit, height: shape.h * fit };
  }
  const { points } = shape;
  const { left, top, right, bottom } = boundsOf(points);
  let best = { point: shapeCenter(shape), room: 0 };
  for (let i = 1; i < SAMPLES; i += 1) {
    for (let j = 1; j < SAMPLES; j += 1) {
      const point = [left + ((right - left) * i) / SAMPLES, top + ((bottom - top) * j) / SAMPLES];
      if (isStrictlyInside(point, points)) {
        const room = Math.min(...edgesOf(points).map((edge) => distanceToSegment(point, edge)));
        if (room > best.room) best = { point, room };
      }
    }
  }
  return { x: best.point[0], y: best.point[1], width: best.room * 2, height: best.room * 2 };
};

export const isInsideMap = (shape, map) => {
  const { left, top, right, bottom } = shapeBounds(shape);
  return left >= -TOUCH && top >= -TOUCH && right <= map.width + TOUCH && bottom <= map.height + TOUCH;
};
