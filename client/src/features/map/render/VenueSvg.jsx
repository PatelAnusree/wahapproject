import { memo, useMemo } from "react";
import { shapeBounds, shapePoints } from "../shared/geometry";
import { Barrier, Pin, PlaceArt, Tree, hashOf } from "./artwork";
import { plantScenery } from "./scenery";
import { isGate } from "./theme";

const pathOf = (shape) => {
  const path = shapePoints(shape).map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");
  return shape.type === "polyline" ? path : `${path} Z`;
};

/** An area, or a line with its width, in one colour. */
const Area = ({ shape, fill, grow = 0 }) =>
  shape.type === "polyline" ? (
    <path d={pathOf(shape)} fill="none" stroke={fill} strokeWidth={shape.thickness + grow * 2} strokeLinecap="round" strokeLinejoin="round" />
  ) : (
    <path d={pathOf(shape)} fill={fill} stroke={grow > 0 ? fill : "none"} strokeWidth={grow * 2} strokeLinejoin="round" />
  );

/** The upright box a place is drawn in. Quarter turns swap its sides, so drawings never lie on their side. */
const frameOf = (shape) => {
  if (shape.type !== "rect") {
    const { left, top, right, bottom } = shapeBounds(shape);
    return { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top, turn: 0 };
  }
  const quarter = Math.round(shape.rotation / 90);
  const [w, h] = quarter % 2 ? [shape.h, shape.w] : [shape.w, shape.h];
  return { x: shape.x, y: shape.y, w, h, turn: shape.rotation - quarter * 90 };
};

const LINE = 1.05;
const LETTER = 0.5; // average width of a letter, compared to its height

/** Break a name into at most two lines of similar length. */
const linesOf = (name) => {
  const words = name.split(" ");
  if (words.length < 2 || name.length < 10) return [name];
  const options = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
  return options.sort((a, b) => Math.max(...a.map((l) => l.length)) - Math.max(...b.map((l) => l.length)))[0];
};

const Place = memo(function Place({ feature, scale, indoor, problem }) {
  const { x, y, w, h, turn } = frameOf(feature.shape);
  const name = feature.label.trim();
  const gate = isGate(feature.placeType);
  const largest = Math.min(15, h * 0.2);
  const lines = name.length * LETTER * largest <= w ? [name] : linesOf(name);
  const longest = Math.max(...lines.map((line) => line.length), 1);
  const text = Math.min(largest, (w * 1.02) / (longest * LETTER));
  const shown = !gate && name && text * scale >= 6.5;
  const room = shown ? lines.length * text * LINE + 1 : 0; // The name sits under the drawing, inside the place.
  const artHeight = gate ? h : h - Math.max(room, h * 0.16);
  const pin = Math.min(Math.max(17, 20 / scale), 34, Math.min(w, h) * 0.62);
  const important = feature.placeType !== "stall" && !gate;
  return (
    <g data-feature={feature.id} transform={`translate(${x} ${y})${turn ? ` rotate(${turn})` : ""}`}>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} fill="#ffffff" fillOpacity="0" />
      <g transform={`translate(0 ${(artHeight - h) / 2})`} pointerEvents="none">
        <PlaceArt type={feature.placeType} label={name} w={w * 0.94} h={artHeight * 0.96} indoor={indoor} />
      </g>
      {important && (
        <g transform={`translate(${w / 2 - pin * 0.2} ${-h / 2 + pin * 0.75})`}><Pin type={feature.placeType} label={name} size={pin} /></g>
      )}
      {shown && (
        <text
          textAnchor="middle" fontFamily="var(--font)" fontSize={text} fontWeight="750" fill="#17302b"
          stroke="#ffffff" strokeOpacity="0.92" strokeWidth={text * 0.26} strokeLinejoin="round" paintOrder="stroke" pointerEvents="none"
        >
          {lines.map((line, i) => <tspan key={i} x="0" y={h / 2 - (lines.length - 1 - i) * text * LINE - text * 0.16}>{line}</tspan>)}
        </text>
      )}
      {problem && <rect x={-w / 2} y={-h / 2} width={w} height={h} fill="none" stroke="#dc2626" strokeWidth="3" />}
    </g>
  );
});

const Shrub = ({ x, y, size }) => (
  <g transform={`translate(${x} ${y})`}>
    <ellipse cy={size * 0.4} rx={size} ry={size * 0.3} fill="#1d3320" opacity="0.18" />
    <circle cx={-size * 0.45} r={size * 0.5} fill="#5c9a45" /><circle cx={size * 0.45} r={size * 0.5} fill="#5c9a45" />
    <circle cy={-size * 0.2} r={size * 0.6} fill="#79b457" />
  </g>
);
const Flowers = ({ x, y, size, seed }) => (
  <g transform={`translate(${x} ${y})`} fill={["#f4f1ea", "#f3c13a", "#e2739b"][seed % 3]}>
    {[[0, 0], [0.8, 0.3], [-0.7, 0.4], [0.2, 0.8], [-0.3, -0.6]].map(([dx, dy]) => <circle key={`${dx}${dy}`} cx={dx * size} cy={dy * size} r="1.5" />)}
  </g>
);

const Patterns = () => (
  <defs>
    <pattern id="vs-grass" width="60" height="60" patternUnits="userSpaceOnUse">
      <rect width="60" height="60" fill="#b4d17c" />
      <path d="M0 0 H30 V60 H0 Z" fill="#aecb74" />
      <path d="M8 14 l1.5 -4 l1.5 4 M42 8 l1.5 -4 l1.5 4 M22 40 l1.5 -4 l1.5 4 M50 46 l1.5 -4 l1.5 4" fill="none" stroke="#8fb258" strokeWidth="1" strokeLinecap="round" />
    </pattern>
    <pattern id="vs-path" width="46" height="46" patternUnits="userSpaceOnUse">
      <rect width="46" height="46" fill="#f1e6cd" />
      <g fill="#dcccaa"><circle cx="7" cy="9" r="1" /><circle cx="29" cy="5" r="0.8" /><circle cx="18" cy="25" r="1" /><circle cx="39" cy="31" r="1" /><circle cx="9" cy="39" r="0.8" /></g>
    </pattern>
    <pattern id="vs-floor" width="40" height="40" patternUnits="userSpaceOnUse">
      <rect width="40" height="40" fill="#f2efe9" /><path d="M0 0 H40 M0 0 V40" stroke="#dfd9ce" strokeWidth="1" />
    </pattern>
    <pattern id="vs-paving" width="24" height="24" patternUnits="userSpaceOnUse">
      <rect width="24" height="24" fill="#d3cec3" /><path d="M0 0 H24 M0 12 H24 M0 0 V12 M12 12 V24" stroke="#beb8ab" strokeWidth="1" />
    </pattern>
    <pattern id="vs-water" width="70" height="44" patternUnits="userSpaceOnUse">
      <rect width="70" height="44" fill="#58b2d8" />
      <path d="M6 12 q6 -5 12 0 t12 0 M40 32 q6 -5 12 0 t12 0" fill="none" stroke="#9ad6ec" strokeWidth="1.6" strokeLinecap="round" />
    </pattern>
    <pattern id="vs-hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="10" height="10" fill="#fee2e2" /><rect width="3" height="10" fill="#fca5a5" />
    </pattern>
  </defs>
);

const bottomOf = (shape) => shapeBounds(shape).bottom;

/** The finished, illustrated map in map units, for use inside an <svg>. */
function VenueSvg({ features, width, height, scale = 1, problemIds }) {
  const indoor = features.some(({ kind, surface }) => kind === "corridor" && surface === "floor");
  const scenery = useMemo(() => (indoor ? [] : plantScenery(features, width, height)), [features, width, height, indoor]);
  const base = features.filter(({ kind }) => kind === "corridor" || kind === "ground");
  const walkway = indoor ? "url(#vs-floor)" : "url(#vs-path)";

  // Things further down the map stand in front.
  const standing = useMemo(
    () => [
      ...features.filter(({ kind }) => kind === "place" || kind === "obstacle").map((feature) => ({ feature, bottom: bottomOf(feature.shape) })),
      ...scenery.map((plant) => ({ plant, bottom: plant.y + plant.size / 2 })),
    ].sort((a, b) => a.bottom - b.bottom),
    [features, scenery]
  );

  return (
    <g clipPath="url(#vs-sheet)">
      <Patterns />
      <clipPath id="vs-sheet"><rect width={width} height={height} /></clipPath>
      <rect width={width} height={height} fill={indoor ? "#cfd6d8" : "url(#vs-grass)"} />

      <g pointerEvents="none">
        {/* Kerbs first, so joined walkways read as one. */}
        {base.filter(({ kind, shape }) => kind === "corridor" && !(indoor && shape.type === "polyline")).map(({ id, shape }) => <Area key={id} shape={shape} fill={indoor ? "#4b5960" : "#c4ae80"} grow={indoor ? 5 : 2.2} />)}
        {base.map(({ id, kind, shape, surface }) => {
          if (kind === "corridor") return <Area key={id} shape={shape} fill={walkway} />;
          if (surface === "water") return <g key={id}><Area shape={shape} fill="#e9d9ac" grow={4} /><Area shape={shape} fill="url(#vs-water)" /></g>;
          if (surface === "paving") return <g key={id}><Area shape={shape} fill="#a49d8e" grow={1.5} /><Area shape={shape} fill="url(#vs-paving)" /></g>;
          return <g key={id}><Area shape={shape} fill="#c4ae80" grow={2.2} /><Area shape={shape} fill="url(#vs-grass)" /></g>;
        })}
        {features.filter(({ kind }) => kind === "restricted").map(({ id, shape }) => (
          <path key={id} d={pathOf(shape)} fill="url(#vs-hatch)" stroke="#dc2626" strokeWidth="1.5" strokeDasharray="6 4" />
        ))}
        {features.filter(({ kind }) => kind === "wall").map(({ id, shape }) => (
          <g key={id}><Area shape={shape} fill="#39464c" /><Area shape={{ ...shape, thickness: shape.thickness * 0.5 }} fill="#6c7b82" /></g>
        ))}
      </g>

      {standing.map(({ feature, plant }) => {
        if (plant) {
          const key = `${plant.x}-${plant.y}`;
          if (plant.type === "shrub") return <g key={key} pointerEvents="none"><Shrub {...plant} /></g>;
          if (plant.type === "flowers") return <g key={key} pointerEvents="none"><Flowers {...plant} /></g>;
          return <g key={key} transform={`translate(${plant.x} ${plant.y})`} pointerEvents="none"><Tree size={plant.size} seed={plant.seed} /></g>;
        }
        if (feature.kind === "place") return <Place key={feature.id} feature={feature} scale={scale} indoor={indoor} problem={problemIds?.has(feature.id)} />;
        const { x, y, w, h, turn } = frameOf(feature.shape);
        return (
          <g key={feature.id} transform={`translate(${x} ${y})${turn ? ` rotate(${turn})` : ""}`} pointerEvents="none">
            {feature.look === "tree" ? <Tree size={Math.max(w, h) * 1.25} seed={hashOf(feature.id)} /> : <Barrier w={w} h={h} />}
          </g>
        );
      })}
    </g>
  );
}

export default memo(VenueSvg);
