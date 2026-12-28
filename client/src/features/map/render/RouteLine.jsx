const CORNER = 12; // map units

/** A line through the points with rounded corners. */
const roundedPath = (points) =>
  points.map(([x, y], i) => {
    const [before, after] = [points[i - 1], points[i + 1]];
    if (!before) return `M${x} ${y}`;
    if (!after) return `L${x} ${y}`;
    const towards = ([px, py]) => {
      const length = Math.hypot(px - x, py - y) || 1;
      const t = Math.min(CORNER, length / 2) / length;
      return `${x + (px - x) * t} ${y + (py - y) * t}`;
    };
    return `L${towards(before)} Q${x} ${y} ${towards(after)}`;
  }).join(" ");

/** A route with direction arrows, drawn in map units. Widths stay readable at any zoom. */
function RouteLine({ points, scale }) {
  const line = roundedPath(points);
  const size = 6 / scale;
  const arrows = points.slice(1).flatMap(([x, y], i) => {
    const [px, py] = points[i];
    const length = Math.hypot(x - px, y - py);
    const angle = (Math.atan2(y - py, x - px) * 180) / Math.PI;
    const count = Math.floor(length / (45 / scale));
    return Array.from({ length: count }, (_, n) => {
      const t = (n + 0.5) / count;
      return { x: px + (x - px) * t, y: py + (y - py) * t, angle };
    });
  });
  const [start, end] = [points[0], points[points.length - 1]];
  return (
    <g key={line} className="route-line" pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path className="route-path" d={line} pathLength="1" stroke="#ffffff" strokeWidth={11 / scale} />
      <path className="route-path" d={line} pathLength="1" stroke="#c81d64" strokeWidth={7 / scale} />
      <g className="route-arrows">{arrows.map(({ x, y, angle }, i) => (
        <path
          key={i}
          d={`M${-size / 2} ${-size / 2} L${size / 3} 0 L${-size / 2} ${size / 2}`}
          transform={`translate(${x} ${y}) rotate(${angle})`}
          stroke="#ffffff"
          strokeWidth={2 / scale}
        />
      ))}</g>
      <circle cx={start[0]} cy={start[1]} r={8 / scale} fill="#ffffff" stroke="#15803d" strokeWidth={4 / scale} />
      <path
        className="route-arrows"
        transform={`translate(${end[0]} ${end[1]}) scale(${1 / scale})`}
        d="M0 0 C-4 -9 -12 -14 -12 -23 A12 12 0 1 1 12 -23 C12 -14 4 -9 0 0 Z M-5 -23 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0"
        fill="#c81d64" fillRule="evenodd" stroke="#ffffff" strokeWidth="2"
      />
    </g>
  );
}

export default RouteLine;
