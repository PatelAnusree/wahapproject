/** Trees and shrubs that only decorate free grass. They never stand on a walkway or beside a place. */
import { boundsOf, shapePoints } from "../shared/geometry";

const SPACING = 44;

const contains = (points, x, y) => {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [[ax, ay], [bx, by]] = [points[i], points[j]];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
};
const nearLine = (points, x, y, reach) =>
  points.slice(1).some(([bx, by], i) => {
    const [ax, ay] = points[i];
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - ax - t * dx, y - ay - t * dy) < reach;
  });

/** The same map always gets the same trees. */
const randomFrom = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

export const plantScenery = (features, width, height) => {
  const random = randomFrom(Math.round(width * 7 + height * 13 + features.length));
  const shapes = features.map((feature) => {
    const points = shapePoints(feature.shape);
    return { feature, points, box: boundsOf(points) };
  });
  const isFree = (x, y, margin) => {
    if (x < margin || y < margin || x > width - margin || y > height - margin) return false;
    let grass = true;
    for (const { feature, points, box } of shapes) {
      const reach = margin + (feature.shape.thickness || 0) / 2;
      if (x < box.left - reach || x > box.right + reach || y < box.top - reach || y > box.bottom + reach) continue;
      const line = feature.shape.type === "polyline";
      const close = nearLine(line ? points : [...points, points[0]], x, y, reach);
      if (close) return false;
      if (line || !contains(points, x, y)) continue;
      if (feature.kind === "corridor") grass = false;
      else if (feature.kind === "ground") grass = feature.surface === "grass" || !feature.surface;
      else return false;
    }
    return grass;
  };
  const plants = [];
  for (let row = 0; row * SPACING < height; row += 1) {
    for (let col = 0; col * SPACING < width; col += 1) {
      const [x, y] = [(col + 0.15 + random() * 0.7) * SPACING, (row + 0.15 + random() * 0.7) * SPACING];
      const [roll, size, seed] = [random(), random(), Math.floor(random() * 1000)];
      if (roll < 0.5 && isFree(x, y, 20)) plants.push({ type: "tree", x, y, size: 26 + size * 14, seed });
      else if (isFree(x, y, 9)) plants.push({ type: roll < 0.8 ? "shrub" : "flowers", x, y, size: 7 + size * 5, seed });
    }
  }
  return plants;
};
