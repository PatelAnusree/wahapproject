/**
 * Splits a floor plan picture into areas: where people walk, grass or paving, water,
 * boxes (stalls, stages, rooms) and loose things (trees, barriers). Works on plain pixel
 * arrays, so it can be tested without a browser.
 */
import { areaOf, fitRectangle, traceOutline } from "./outline";

export const AREA = { OBJECT: 0, WALK: 1, GROUND: 2, WATER: 3, OUTSIDE: 4 };

const toLab = (r, g, b) => {
  const linear = [r, g, b].map((v) => (v / 255 > 0.04045 ? ((v / 255 + 0.055) / 1.055) ** 2.4 : v / 255 / 12.92));
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * linear[0] + 0.3576 * linear[1] + 0.1805 * linear[2]) / 0.95047);
  const y = f(0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]);
  const z = f((0.0193 * linear[0] + 0.1192 * linear[1] + 0.9505 * linear[2]) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};
const colorDistance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const chroma = ([, a, b]) => Math.hypot(a, b);
export const isGreen = (lab) => lab[1] < -7 && lab[2] > 4;
export const isBlue = (lab) => lab[2] < -10 && lab[1] < 8 && lab[0] > 35;

const MIN_COLOR_SHARE = 0.0008;
const COLOR_GAP = 13;
const MAX_COLORS = 24;

/** The picture's main colours, and which of them each pixel is nearest to. */
const groupColors = ({ data, width, height }) => {
  const total = width * height;
  const bins = new Map();
  const binOf = new Uint16Array(total);
  for (let i = 0; i < total; i += 1) {
    const p = i * 4;
    const bin = ((data[p] >> 3) << 10) | ((data[p + 1] >> 3) << 5) | (data[p + 2] >> 3);
    binOf[i] = bin;
    const entry = bins.get(bin);
    if (entry) entry.count += 1;
    else bins.set(bin, { count: 1, lab: toLab(((bin >> 10) << 3) + 4, (((bin >> 5) & 31) << 3) + 4, ((bin & 31) << 3) + 4) });
  }
  const colors = [];
  for (const { lab, count } of [...bins.values()].sort((a, b) => b.count - a.count)) {
    if (count < total * MIN_COLOR_SHARE || colors.length >= MAX_COLORS) break;
    if (colors.every((color) => colorDistance(color, lab) > COLOR_GAP)) colors.push(lab);
  }
  const nearest = new Map();
  for (const [bin, { lab }] of bins) {
    let best = 0;
    for (let c = 1; c < colors.length; c += 1) if (colorDistance(colors[c], lab) < colorDistance(colors[best], lab)) best = c;
    nearest.set(bin, best);
  }
  return { colors, group: Uint8Array.from(binOf, (bin) => nearest.get(bin)) };
};

/** Connected areas of pixels that pass `test` and share a value. */
export const findRegions = (value, test, width, height) => {
  const labels = new Int32Array(value.length);
  const regions = [null];
  const queue = new Int32Array(value.length);
  for (let start = 0; start < value.length; start += 1) {
    if (labels[start] || !test(value[start])) continue;
    const id = regions.length;
    const own = value[start];
    const region = { id, start, value: own, count: 0, left: width, right: 0, top: height, bottom: 0, onBorder: false };
    let head = 0;
    queue[0] = start;
    region.count = 1;
    labels[start] = id;
    const visit = (next, valid) => {
      if (valid && !labels[next] && value[next] === own) {
        labels[next] = id;
        queue[region.count++] = next;
      }
    };
    while (head < region.count) {
      const cell = queue[head++];
      const x = cell % width;
      const y = (cell - x) / width;
      region.left = Math.min(region.left, x);
      region.right = Math.max(region.right, x + 1);
      region.top = Math.min(region.top, y);
      region.bottom = Math.max(region.bottom, y + 1);
      if (!x || !y || x === width - 1 || y === height - 1) region.onBorder = true;
      visit(cell - 1, x > 0);
      visit(cell + 1, x < width - 1);
      visit(cell - width, y > 0);
      visit(cell + width, y < height - 1);
    }
    regions.push(region);
  }
  return { labels, regions: regions.slice(1) };
};

/** Distance from every pixel that is set to the nearest one that is not (roughly, in pixels). */
export const depthOf = (mask, width, height) => {
  const depth = new Float32Array(mask.length);
  const at = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? 1e6 : depth[y * width + x]);
  for (let y = 0, i = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1, i += 1) {
      depth[i] = mask[i] ? Math.min(at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.4, at(x + 1, y - 1) + 1.4) : 0;
    }
  }
  for (let y = height - 1, i = mask.length - 1; y >= 0; y -= 1) {
    for (let x = width - 1; x >= 0; x -= 1, i -= 1) {
      if (mask[i]) depth[i] = Math.min(depth[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.4, at(x - 1, y + 1) + 1.4);
    }
  }
  return depth;
};

/** Remove parts thinner than about twice `radius`, such as outlines and letters. */
const dropThin = (mask, radius, width, height) => {
  const depth = depthOf(mask, width, height);
  const away = Uint8Array.from(depth, (d) => (d > radius ? 0 : 1));
  const back = depthOf(away, width, height);
  return Uint8Array.from(mask, (m, i) => (m && back[i] <= radius ? 1 : 0));
};

const outlineOf = (labels, region, width, height) =>
  traceOutline((x, y) => x >= 0 && y >= 0 && x < width && y < height && labels[y * width + x] === region.id, region.start, width);

const deepest = (labels, id, depth, region, width) => {
  let most = 0;
  for (let y = region.top; y < region.bottom; y += 1) {
    for (let x = region.left; x < region.right; x += 1) {
      const i = y * width + x;
      if (labels[i] === id && depth[i] > most) most = depth[i];
    }
  }
  return most;
};

/** The colour people most likely walk on: pale, reaching across the plan, and wider than a drawn line. */
const guessWalkway = ({ colors, group }, { width, height }) => {
  const total = width * height;
  let best = { score: 0, color: 0 };
  colors.forEach((lab, color) => {
    const wide = dropThin(Uint8Array.from(group, (g) => (g === color ? 1 : 0)), 2.5, width, height);
    const { regions } = findRegions(wide, (v) => v === 1, width, height);
    const largest = regions.reduce((a, b) => (b.count > (a?.count || 0) ? b : a), null);
    if (!largest) return;
    const span = Math.min((largest.right - largest.left) / width, (largest.bottom - largest.top) / height);
    const share = largest.count / total;
    if (span < 0.3 || share < 0.02) return;
    const pale = (0.35 + (0.65 * lab[0]) / 100) * Math.max(0.05, 1 - chroma(lab) / 45);
    const score = span * pale * (isGreen(lab) || isBlue(lab) ? 0.25 : 1) * (1 - share * 0.6);
    if (score > best.score) best = { score, color };
  });
  return best.color;
};

/**
 * `image` is { data, width, height } with RGBA bytes. `walkwayAt` is an optional [x, y]
 * the organizer pointed at to say "this is a walkway".
 */
export const segmentPlan = (image, { walkwayAt } = {}) => {
  const { width, height } = image;
  const total = width * height;
  const grouped = groupColors(image);
  const { colors, group } = grouped;
  const walkway = walkwayAt ? group[Math.floor(walkwayAt[1]) * width + Math.floor(walkwayAt[0])] : guessWalkway(grouped, image);

  // Walkways: the large connected areas of that colour. Small ones are boxes that happen to match.
  const byColor = findRegions(group, () => true, width, height);
  const paths = byColor.regions.filter((region) => region.value === walkway).sort((a, b) => b.count - a.count);
  const main = walkwayAt
    ? paths.find((region) => region.id === byColor.labels[Math.floor(walkwayAt[1]) * width + Math.floor(walkwayAt[0])])
    : paths.find((region) => !region.onBorder && region.count > paths[0].count * 0.5) || paths[0];
  const walkIds = new Set([main.id]);
  const outsideIds = new Set();
  for (const region of paths) {
    if (region === main || region.count < total * 0.004) continue;
    const box = (region.right - region.left) * (region.bottom - region.top);
    if (region.onBorder && box > main.count && region.count < main.count * 0.5) outsideIds.add(region.id);
    else if (region.count > main.count * 0.12 && region.count < box * 0.75) walkIds.add(region.id);
  }

  const kind = new Uint8Array(total);
  byColor.labels.forEach((id, i) => {
    if (walkIds.has(id)) kind[i] = AREA.WALK;
    else if (outsideIds.has(id)) kind[i] = AREA.OUTSIDE;
  });

  // Letters, arrows and thin lines drawn on a walkway do not stop anyone.
  const notWalk = Uint8Array.from(kind, (k) => (k === AREA.WALK ? 0 : 1));
  const depth = depthOf(notWalk, width, height);
  const gaps = findRegions(notWalk, (v) => v === 1, width, height);
  const ink = new Set(
    gaps.regions
      .filter((region) => !region.onBorder && Math.max(region.right - region.left, region.bottom - region.top) < 45)
      .filter((region) => deepest(gaps.labels, region.id, depth, region, width) < 3)
      .map(({ id }) => id)
  );
  gaps.labels.forEach((id, i) => {
    if (ink.has(id)) kind[i] = AREA.WALK;
  });

  // Ground: grass, or whatever else fills the space around things up to the edge of the plan.
  const shares = colors.map(() => 0);
  group.forEach((g, i) => {
    if (kind[i] === AREA.OBJECT) shares[g] += 1 / total;
  });
  const touchesEdge = colors.map((_, c) => byColor.regions.some((r) => r.value === c && r.onBorder && r.count > total * 0.02));
  const ground = colors.map((lab, c) => c !== walkway && ((isGreen(lab) && shares[c] > 0.1) || (touchesEdge[c] && shares[c] > 0.12)));
  const waterIds = new Set(
    byColor.regions
      .filter((region) => region.value !== walkway && !ground[region.value] && isBlue(colors[region.value]) && region.count > total * 0.008)
      .filter((region) => {
        const outline = outlineOf(byColor.labels, region, width, height);
        const box = fitRectangle(outline);
        return areaOf(outline) < box.w * box.h * 0.9;
      })
      .map(({ id }) => id)
  );
  for (let i = 0; i < total; i += 1) {
    if (kind[i] !== AREA.OBJECT) continue;
    if (ground[group[i]]) kind[i] = AREA.GROUND;
    else if (waterIds.has(byColor.labels[i])) kind[i] = AREA.WATER;
  }

  // Boxes: evenly filled rectangles. An outline around a filled box counts once.
  const smallest = Math.max(width, height) * 0.02;
  const candidates = [];
  for (const region of byColor.regions) {
    const [w, h] = [region.right - region.left, region.bottom - region.top];
    if (Math.min(w, h) < smallest || walkIds.has(region.id) || outsideIds.has(region.id) || waterIds.has(region.id)) continue;
    if (ground[region.value] || w * h > total * 0.3) continue;
    const outline = outlineOf(byColor.labels, region, width, height);
    const area = areaOf(outline);
    const box = fitRectangle(outline);
    if (Math.min(box.w, box.h) < smallest || area < box.w * box.h * 0.84) continue;
    if (region.count < area * 0.3) continue; // Only an outline; what it surrounds is found by itself.
    candidates.push({ ...box, area, color: colors[region.value], left: region.left, right: region.right, top: region.top, bottom: region.bottom });
  }
  candidates.sort((a, b) => b.area - a.area);
  const boxes = [];
  for (const box of candidates) {
    const inOther = boxes.some((o) => box.left >= o.left - 2 && box.right <= o.right + 2 && box.top >= o.top - 2 && box.bottom <= o.bottom + 2);
    if (!inOther) boxes.push(box);
  }

  // Everything else that is solid: trees, barriers, pillars, drawings.
  const rest = Uint8Array.from(kind, (k) => (k === AREA.OBJECT ? 1 : 0));
  for (const box of boxes) {
    const margin = 4;
    for (let y = Math.max(0, box.top - margin); y < Math.min(height, box.bottom + margin); y += 1) {
      for (let x = Math.max(0, box.left - margin); x < Math.min(width, box.right + margin); x += 1) rest[y * width + x] = 0;
    }
  }
  const solid = dropThin(rest, 1.6, width, height);
  const loose = findRegions(solid, (v) => v === 1, width, height);
  const blobs = [];
  for (const region of loose.regions) {
    const [w, h] = [region.right - region.left, region.bottom - region.top];
    if (region.count < 40 || w * h > total * 0.3) continue;
    const outline = outlineOf(loose.labels, region, width, height);
    const counts = new Map();
    let beside = 0;
    for (let y = region.top; y < region.bottom; y += 1) {
      for (let x = region.left; x < region.right; x += 1) {
        const i = y * width + x;
        if (loose.labels[i] === region.id) counts.set(group[i], (counts.get(group[i]) || 0) + 1);
      }
    }
    const reach = 5;
    let around = 0;
    for (const [x, y] of outline) {
      for (const [dx, dy] of [[-reach, 0], [reach, 0], [0, -reach], [0, reach]]) {
        const [px, py] = [x + dx, y + dy];
        if (px < 0 || py < 0 || px >= width || py >= height) continue;
        const i = py * width + px;
        if (loose.labels[i] === region.id) continue;
        around += 1;
        if (kind[i] === AREA.WALK) beside += 1;
      }
    }
    const color = colors[[...counts].sort((a, b) => b[1] - a[1])[0][0]];
    const green = [...counts].reduce((sum, [c, n]) => sum + (isGreen(colors[c]) ? n : 0), 0) / region.count;
    blobs.push({ ...region, ...fitRectangle(outline), outline, area: areaOf(outline), color, green, onWalkway: around ? beside / around : 0 });
  }

  // Walkable ground as one outline, and the islands of ground inside it. Slivers too narrow to
  // walk through are dropped, and so are walkways that nothing connects to the main one.
  const roomy = dropThin(Uint8Array.from(kind, (k) => (k === AREA.WALK ? 1 : 0)), 2, width, height);
  const walk = findRegions(roomy, (v) => v === 1, width, height);
  const largest = walk.regions.reduce((a, b) => (b.count > (a?.count || 0) ? b : a), null);
  const separate = walk.regions.some((region) => region !== largest && region.count > total * 0.01);
  walk.labels.forEach((id, i) => {
    if (kind[i] === AREA.WALK && id !== largest?.id) kind[i] = AREA.GROUND;
  });
  const walkways = largest ? [outlineOf(walk.labels, largest, width, height)] : [];
  const land = findRegions(Uint8Array.from(kind, (k) => (k === AREA.WALK ? 0 : 1)), (v) => v === 1, width, height);
  const groundIn = new Map();
  land.labels.forEach((id, i) => {
    if (id && (kind[i] === AREA.GROUND || kind[i] === AREA.WATER)) groundIn.set(id, (groundIn.get(id) || 0) + 1);
  });
  const islands = land.regions
    .filter((region) => !region.onBorder && region.count > 60 && (groundIn.get(region.id) || 0) > region.count * 0.2)
    .sort((a, b) => b.count - a.count)
    .map((region) => outlineOf(land.labels, region, width, height));
  const waters = byColor.regions.filter(({ id }) => waterIds.has(id)).map((region) => outlineOf(byColor.labels, region, width, height));
  const outdoor = colors.some((lab, c) => ground[c] && isGreen(lab));

  return { kind, width, height, walkways, islands, waters, boxes, blobs, outdoor, separate, walkwayColor: colors[walkway] };
};
