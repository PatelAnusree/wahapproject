/** A route with direction arrows, drawn in map units. Widths stay readable at any zoom. */
function RouteLine({ points, scale }) {
  const line = points.map((point) => point.join()).join(" ");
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
    <g pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <polyline points={line} stroke="#ffffff" strokeWidth={11 / scale} />
      <polyline points={line} stroke="#ff0844" strokeWidth={7 / scale} />
      {arrows.map(({ x, y, angle }, i) => (
        <path
          key={i}
          d={`M${-size / 2} ${-size / 2} L${size / 3} 0 L${-size / 2} ${size / 2}`}
          transform={`translate(${x} ${y}) rotate(${angle})`}
          stroke="#ffffff"
          strokeWidth={2 / scale}
        />
      ))}
      <circle cx={start[0]} cy={start[1]} r={8 / scale} fill="#ffffff" stroke="#15803d" strokeWidth={4 / scale} />
      <circle cx={end[0]} cy={end[1]} r={8 / scale} fill="#ff0844" stroke="#ffffff" strokeWidth={3 / scale} />
    </g>
  );
}

export default RouteLine;
