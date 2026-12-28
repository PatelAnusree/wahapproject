import { memo } from "react";
import { entranceOf, labelBox, shapePoints } from "../shared/geometry";
import { pinOf } from "./artwork";
import { placeStyle } from "./theme";

const pathOf = (shape) => {
  const path = shapePoints(shape).map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");
  return shape.type === "polyline" ? path : `${path} Z`;
};

const COLORS = {
  corridor: "#a8d8d5",
  corridorEdge: "#a9c2bf",
  ground: { grass: "#9cc46a", paving: "#c9c4b8", water: "#5fb3d9" },
  tree: "#4f8f3f",
  wall: "#06363b",
  obstacle: "#7d9c9a",
  obstacleEdge: "#456a6e",
  restricted: "#dc2626",
};

const Corridor = ({ shape, edge }) => {
  const color = edge ? COLORS.corridorEdge : COLORS.corridor;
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
  return <path className="vs-entrance" d={`M${base(1)} L${tip[0]} ${tip[1]} L${base(-1)} Z`} fill="#06363b" />;
};

/** Icon and name, sized to the place and left out when too small to read. */
const PlaceLabel = ({ feature, scale }) => {
  const { x, y, width, height } = labelBox(feature.shape);
  const name = feature.label.trim();
  const icon = Math.min(height * 0.36, width * 0.5, 26);
  const text = Math.min(height * 0.2, (width * 1.65) / Math.max(name.length, 4), 13);
  const showText = name && text * scale >= 6;
  if (icon * scale < 7) return null;
  const [Icon, color] = pinOf(feature.placeType, name);
  const middle = showText ? y - icon * 0.45 : y;
  return (
    <g textAnchor="middle" pointerEvents="none" fontFamily="var(--font)">
      <circle cx={x} cy={middle} r={icon * 0.55} fill={color} />
      <Icon x={x - icon * 0.3} y={middle - icon * 0.3} size={icon * 0.6} color="#ffffff" />
      {showText && (
        <text x={x} y={y + text * 1.35} fontSize={text} fontWeight="700" fill="#06363b">{name}</text>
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

/** The editor's plain shapes, see-through so the uploaded plan stays visible underneath. */
function TracingSvg({ features, scale = 1, problemIds }) {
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
      <g opacity="0.6">
        {/* All edges first, so joined corridors read as one path. */}
        <g pointerEvents="none">{corridors.map(({ id, shape }) => <Corridor key={id} shape={shape} edge />)}</g>
        {/* In drawing order, which also decides what is walkable. */}
        {features.filter(({ kind }) => kind === "corridor" || kind === "ground").map(({ id, kind, shape, surface }) => (
          <g key={id} data-feature={id}>
            {kind === "corridor" ? <Corridor shape={shape} /> : <path d={pathOf(shape)} fill={COLORS.ground[surface] || COLORS.ground.grass} />}
          </g>
        ))}
      </g>
      <g opacity="0.75">
        {of("restricted").map(({ id, shape }) => (
          <path key={id} data-feature={id} d={pathOf(shape)} fill="url(#vs-hatch)" stroke={COLORS.restricted} strokeWidth="1.5" strokeDasharray="6 4" />
        ))}
        {of("obstacle").map(({ id, shape, look }) => (
          <path key={id} data-feature={id} d={pathOf(shape)} fill={look === "tree" ? COLORS.tree : COLORS.obstacle} stroke={COLORS.obstacleEdge} strokeWidth="1.5" strokeLinejoin="round" />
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

export default memo(TracingSvg);
