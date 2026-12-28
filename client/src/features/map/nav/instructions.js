const LANDMARK_DISTANCE = 60; // map units

export const formatDistance = (meters) =>
  meters < 10 ? `${Math.max(1, Math.round(meters))} m` : meters < 1000 ? `${Math.round(meters / 5) * 5} m` : `${(meters / 1000).toFixed(1)} km`;

export const formatTime = (seconds) => (seconds < 60 ? "less than 1 min" : `about ${Math.round(seconds / 60)} min`);

const turnBetween = ([ax, ay], [bx, by]) => {
  // y points down, so a positive angle is a turn to the right.
  const angle = (Math.atan2(ax * by - ay * bx, ax * bx + ay * by) * 180) / Math.PI;
  const side = angle > 0 ? "right" : "left";
  if (Math.abs(angle) < 20) return null;
  if (Math.abs(angle) < 60) return { side, text: `bear ${side}` };
  if (Math.abs(angle) > 150) return { side, text: "turn around" };
  return { side, text: `turn ${side}` };
};

/** Only the bends worth saying aloud: a curve becomes one or two turns instead of many. */
export const mainBends = (points, tolerance = 22) => {
  if (points.length < 3) return points;
  const [[ax, ay], [bx, by]] = [points[0], points[points.length - 1]];
  const length = Math.hypot(bx - ax, by - ay);
  let [worst, index] = [0, 0];
  points.forEach(([x, y], i) => {
    const d = length ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length : Math.hypot(x - ax, y - ay);
    if (d > worst) [worst, index] = [d, i];
  });
  if (worst <= tolerance) return [points[0], points[points.length - 1]];
  return [...mainBends(points.slice(0, index + 1), tolerance).slice(0, -1), ...mainBends(points.slice(index), tolerance)];
};

const capitalize = (text) => text[0].toUpperCase() + text.slice(1);

/**
 * Turn-by-turn directions for a route's corner points.
 * `landmarks` is [{ name, point }], normally every place's entrance.
 * Each step is { text, length } with the distance walked after it, in map units.
 */
export const buildInstructions = (points, { fromName, toName, landmarks = [], shortStep = 15 }) => {
  const legs = points.slice(1).map(([x, y], i) => {
    const [px, py] = points[i];
    return { vector: [x - px, y - py], length: Math.hypot(x - px, y - py), start: points[i] };
  });
  if (!legs.length) return [{ text: `You are at ${toName}`, length: 0 }];

  const nearest = ([x, y]) =>
    landmarks
      .filter(({ name }) => name !== fromName && name !== toName)
      .map(({ name, point }) => ({ name, distance: Math.hypot(point[0] - x, point[1] - y) }))
      .filter(({ distance }) => distance <= LANDMARK_DISTANCE)
      .sort((a, b) => a.distance - b.distance)[0];

  const steps = [{ text: `Start at ${fromName} and walk straight`, length: legs[0].length }];
  legs.slice(1).forEach((leg, i) => {
    const turn = turnBetween(legs[i].vector, leg.vector);
    const isLast = i === legs.length - 2;
    if (!turn) {
      steps[steps.length - 1].length += leg.length;
      return;
    }
    if (i === 0 && legs[0].length <= shortStep && !(isLast && leg.length <= shortStep)) {
      // The few steps out of the door are not worth their own instruction.
      steps[0] = { text: `Leave ${fromName} and ${turn.text}`, length: legs[0].length + leg.length };
      return;
    }
    if (isLast && leg.length <= shortStep && turn.text !== "turn around") {
      steps[steps.length - 1].length += leg.length;
      steps.push({ text: `${toName} is on your ${turn.side}`, length: 0, arrived: true });
      return;
    }
    const landmark = nearest(leg.start);
    steps.push({ text: `${capitalize(turn.text)}${landmark ? ` near ${landmark.name}` : ""}`, length: leg.length });
  });
  if (!steps[steps.length - 1].arrived) steps.push({ text: `Arrive at ${toName}`, length: 0, arrived: true });
  return steps.map(({ text, length }) => ({ text, length }));
};
