import { rectBetween, shapePoints } from "../shared/geometry";

const RECT_HANDLES = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
const middleOf = ([ax, ay], [bx, by]) => [(ax + bx) / 2, (ay + by) / 2];

/** A dot with a larger invisible area, so it is easy to hit with a finger. */
const Handle = ({ name, at: [x, y], scale, className = "" }) => (
  <g data-handle={name} className={`sh-handle ${className}`}>
    <circle cx={x} cy={y} r={14 / scale} fill="transparent" />
    <circle className="sh-dot" cx={x} cy={y} r={6 / scale} />
  </g>
);

/** Outline and drag handles for the selected shape. Sizes stay constant on screen. */
export function SelectionHandles({ feature, scale, activePoint }) {
  const { shape } = feature;
  const points = shapePoints(shape);
  const path = points.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ") + (shape.type === "polyline" ? "" : " Z");

  if (shape.type === "rect") {
    const [topLeft, topRight, bottomRight] = points;
    const top = middleOf(topLeft, topRight);
    const length = Math.hypot(topRight[0] - bottomRight[0], topRight[1] - bottomRight[1]) || 1;
    const knob = [
      top[0] + ((topRight[0] - bottomRight[0]) / length) * (30 / scale),
      top[1] + ((topRight[1] - bottomRight[1]) / length) * (30 / scale),
    ];
    const position = ([sx, sy]) => {
      const corner = (x, y) => points[y < 0 ? (x < 0 ? 0 : 1) : x < 0 ? 3 : 2];
      if (sx && sy) return corner(sx, sy);
      return sx ? middleOf(corner(sx, -1), corner(sx, 1)) : middleOf(corner(-1, sy), corner(1, sy));
    };
    return (
      <g>
        <path className="sh-outline" d={path} />
        <line className="sh-outline" x1={top[0]} y1={top[1]} x2={knob[0]} y2={knob[1]} />
        {RECT_HANDLES.map((side) => (
          <Handle key={side.join()} name={`size:${side.join(":")}`} at={position(side)} scale={scale} />
        ))}
        <Handle name="rotate" at={knob} scale={scale} className="is-rotate" />
      </g>
    );
  }

  const sides = shape.type === "polygon" ? points.length : points.length - 1;
  return (
    <g>
      <path className="sh-outline" d={path} />
      {points.slice(0, sides).map((point, i) => (
        <Handle key={`m${i}`} name={`middle:${i}`} at={middleOf(point, points[(i + 1) % points.length])} scale={scale} className="is-middle" />
      ))}
      {points.map((point, i) => (
        <Handle key={`p${i}`} name={`point:${i}`} at={point} scale={scale} className={i === activePoint ? "is-active" : ""} />
      ))}
    </g>
  );
}

/** The shape being drawn right now. */
export function DrawingPreview({ drawing, scale }) {
  if (!drawing) return null;
  if (drawing.type === "rect") {
    const { x, y, w, h } = rectBetween(drawing.start, drawing.end);
    return <rect className="sh-drawing" x={x - w / 2} y={y - h / 2} width={w} height={h} />;
  }
  if (drawing.type === "scale") {
    const { start, end } = drawing;
    return <line className="sh-drawing is-scale" x1={start[0]} y1={start[1]} x2={end[0]} y2={end[1]} />;
  }
  const points = drawing.hover ? [...drawing.points, drawing.hover] : drawing.points;
  return (
    <g pointerEvents="none">
      <polyline className="sh-drawing is-open" points={points.map((p) => p.join()).join(" ")} />
      {drawing.points.map(([x, y], i) => (
        <circle key={i} className="sh-dot" cx={x} cy={y} r={(i ? 5 : 7) / scale} />
      ))}
    </g>
  );
}
