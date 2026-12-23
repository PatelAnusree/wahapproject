import { memo } from "react";
import { entranceOf, labelBox, shapePoints } from "../shared/geometry";
import { placeStyle } from "./theme";

const pathOf = (shape) => {
  const path = shapePoints(shape).map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");
  return shape.type === "polyline" ? path : `${path} Z`;
};

const COLORS = {
  floor: "#dfe5ec",
  corridor: "#ffffff",
  corridorEdge: "#b6c2d0",
  tracedCorridor: "#bfdbfe", // White would be invisible on most floor plans.
  wall: "#334155",
  obstacle: "#94a3b8",
  obstacleEdge: "#64748b",
  restricted: "#dc2626",
};

const Corridor = ({ shape, edge, tracing }) => {
  const color = edge ? COLORS.corridorEdge : tracing ? COLORS.tracedCorridor : COLORS.corridor;
  const extra = edge ? 3 : 0;
  return shape.type === "polyline" ? (
    <path d={pathOf(shape)} fill="none" stroke={color} strokeWidth={shape.thickness + extra} strokeLinecap="round" strokeLinejoin="round" />
  ) : (
    <path d={pathOf(shape)} fill={color} stroke={color} strokeWidth={extra} strokeLinejoin="round" />
  );
};

const Entrance = ({ shape, entrance }) => {
  const { point, outward, length } = entranceOf(shape, entrance);
  const half = Math.min(length * 0.2, 9);
  const along = [-outward[1] * half, outward[0] * half];
  const tip = [point[0] + outward[0] * 7, point[1] + outward[1] * 7];
  const base = (sign) => `${point[0] + sign * along[0]} ${point[1] + sign * along[1]}`;
  return <path className="vs-entrance" d={`M${base(1)} L${tip[0]} ${tip[1]} L${base(-1)} Z`} fill="#0f172a" />;
};

/** Icon and name, sized to the place and left out when too small to read. */
const PlaceLabel = ({ feature, scale }) => {
  const { x, y, width, height } = labelBox(feature.shape);
  const name = feature.label.trim();
  const icon = Math.min(height * 0.36, width * 0.5, 26);
  const text = Math.min(height * 0.2, (width * 1.65) / Math.max(name.length, 4), 13);
  const showText = name && text * scale >= 6;
  if (icon * scale < 7) return null;
  return (
    <g textAnchor="middle" pointerEvents="none" fontFamily="'Outfit', sans-serif">
      <text x={x} y={showText ? y - icon * 0.12 : y + icon * 0.35} fontSize={icon}>{placeStyle(feature.placeType).icon}</text>
      {showText && (
        <text x={x} y={y + text * 1.35} fontSize={text} fontWeight="700" fill="#0f172a">{name}</text>
      )}
    </g>
  );
};

const Place = memo(function Place({ feature, scale, problem }) {
  const style = placeStyle(feature.placeType);
  return (
    <g data-feature={feature.id}>
      <path
        d={pathOf(feature.shape)}
        fill={problem ? "#fecaca" : style.fill}
        stroke={problem ? "#dc2626" : style.stroke}
        strokeWidth={problem ? 3 : 1.5}
        strokeLinejoin="round"
      />
      {feature.entrance && <Entrance shape={feature.shape} entrance={feature.entrance} />}
      <PlaceLabel feature={feature} scale={scale} />
    </g>
  );
});

/**
 * Draws a venue in map units, for use inside an <svg>. The editor and the finished map
 * share it, so they always match. `tracing` keeps the floor plan underneath visible.
 */
function VenueSvg({ features, width, height, scale = 1, tracing = false, problemIds }) {
  const of = (kind) => features.filter((feature) => feature.kind === kind);
  const corridors = of("corridor");

  return (
    <g>
      <defs>
        <pattern id="vs-hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="10" height="10" fill="#fee2e2" />
          <rect width="3" height="10" fill="#fca5a5" />
        </pattern>
      </defs>
      {!tracing && <rect width={width} height={height} fill={COLORS.floor} />}

      <g opacity={tracing ? 0.6 : 1}>
        {/* All edges first, so joined corridors read as one path. */}
        <g pointerEvents="none">{corridors.map(({ id, shape }) => <Corridor key={id} shape={shape} edge />)}</g>
        {corridors.map(({ id, shape }) => <g key={id} data-feature={id}><Corridor shape={shape} tracing={tracing} /></g>)}
      </g>
      <g opacity={tracing ? 0.75 : 1}>
        {of("restricted").map(({ id, shape }) => (
          <path key={id} data-feature={id} d={pathOf(shape)} fill="url(#vs-hatch)" stroke={COLORS.restricted} strokeWidth="1.5" strokeDasharray="6 4" />
        ))}
        {of("obstacle").map(({ id, shape }) => (
          <path key={id} data-feature={id} d={pathOf(shape)} fill={COLORS.obstacle} stroke={COLORS.obstacleEdge} strokeWidth="1.5" strokeLinejoin="round" />
        ))}
      </g>
      {of("place").map((feature) => (
        <Place key={feature.id} feature={feature} scale={scale} problem={problemIds?.has(feature.id)} />
      ))}
      {of("wall").map(({ id, shape }) => (
        <path key={id} data-feature={id} d={pathOf(shape)} fill="none" stroke={COLORS.wall} strokeWidth={shape.thickness} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </g>
  );
}

export default memo(VenueSvg);
