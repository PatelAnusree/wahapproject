/**
 * Drawings for the finished map. Each one fills a box of `w` × `h` map units around (0, 0),
 * seen from the front and slightly above. All of them are drawn for WAHAP.
 */
import { memo } from "react";
import { FaCouch, FaInfo, FaMapMarkerAlt, FaMusic, FaParking, FaPlus, FaPuzzlePiece, FaRestroom, FaSignInAlt, FaSignOutAlt, FaStore, FaUtensils } from "react-icons/fa";

const INK = "#2d3a34";
const CLOTH = [
  ["#d6453d", "#fff4e6", "#a92f2b"], ["#2f7fb8", "#f2f8fc", "#215f8c"], ["#e9a21b", "#fff7e0", "#b97a0b"],
  ["#2f9a7c", "#effaf5", "#1f7159"], ["#8a55b5", "#f7f0fc", "#683b8e"], ["#dc6a2c", "#fff1e6", "#ab4c19"],
];
export const hashOf = (text) => [...text].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7);

const Shadow = ({ w, h }) => <ellipse cx={w * 0.04} cy={h * 0.47} rx={w * 0.54} ry={Math.min(h * 0.13, 9)} fill="#1d3320" opacity="0.22" />;

/** A market tent with a striped roof. */
const Tent = ({ w, h, cloth }) => {
  const [main, pale, dark] = cloth;
  const [left, top, eave, base] = [-w / 2, -h / 2, -h * 0.02, h * 0.46];
  const drop = h * 0.13;
  const stripes = 6;
  const step = w / stripes;
  return (
    <g>
      <Shadow w={w} h={h} />
      <rect x={left + w * 0.07} y={eave} width={w * 0.86} height={base - eave} fill="#6b5a48" />
      <rect x={left + w * 0.07} y={eave} width={w * 0.86} height={(base - eave) * 0.4} fill="#3f352b" opacity="0.55" />
      <rect x={left + w * 0.1} y={h * 0.22} width={w * 0.8} height={h * 0.24} fill="#c99a63" />
      <rect x={left + w * 0.06} y={h * 0.18} width={w * 0.88} height={h * 0.07} rx="1" fill="#e6bf8b" />
      {[0.22, 0.4, 0.58, 0.76].map((x, i) => <circle key={x} cx={left + w * x} cy={h * 0.15} r={h * 0.045} fill={["#e2574c", "#f3c13a", "#5aa05a", "#e8833a"][i]} />)}
      <rect x={left + w * 0.05} y={eave} width={w * 0.045} height={base - eave} fill="#f4efe4" />
      <rect x={left + w * 0.905} y={eave} width={w * 0.045} height={base - eave} fill="#d9d2c3" />
      {Array.from({ length: stripes }, (_, i) => {
        const [a, b] = [left + i * step, left + (i + 1) * step];
        const peak = (x) => x * 0.16;
        return (
          <g key={i} fill={i % 2 ? pale : main}>
            <path d={`M${peak(a)} ${top} L${peak(b)} ${top} L${b} ${eave} L${a} ${eave} Z`} />
            <path d={`M${a} ${eave} H${b} V${eave + drop * 0.5} Q${(a + b) / 2} ${eave + drop * 1.3} ${a} ${eave + drop * 0.5} Z`} />
          </g>
        );
      })}
      <path d={`M${w * 0.08} ${top} L0 ${top} L${w * 0.06} ${eave} L${w / 2} ${eave} Z`} fill="#000000" opacity="0.13" />
      <path d={`M${left} ${eave} H${w / 2}`} stroke={dark} strokeWidth="0.8" />
      <path d={`M0 ${top} V${top - h * 0.1}`} stroke={INK} strokeWidth="0.9" />
      <path d={`M0 ${top - h * 0.1} l${w * 0.12} ${h * 0.03} l${-w * 0.12} ${h * 0.03} Z`} fill={dark} />
    </g>
  );
};

/** An indoor stand: back wall, name board and counter. */
const Booth = ({ w, h, cloth }) => {
  const [main, , dark] = cloth;
  return (
    <g>
      <Shadow w={w} h={h} />
      <path d={`M${-w / 2} ${h * 0.42} L${-w * 0.42} ${-h * 0.4} H${w * 0.42} L${w / 2} ${h * 0.42} Z`} fill="#dcd6cb" />
      <rect x={-w * 0.43} y={-h / 2} width={w * 0.86} height={h * 0.56} fill="#fbfaf7" stroke="#b8b2a6" strokeWidth="0.7" />
      <rect x={-w * 0.43} y={-h / 2} width={w * 0.86} height={h * 0.2} fill={main} />
      <rect x={-w * 0.34} y={-h * 0.24} width={w * 0.26} height={h * 0.22} rx="1" fill="#24434a" />
      <rect x={-w * 0.31} y={-h * 0.21} width={w * 0.2} height={h * 0.16} fill="#7cc7d8" />
      {[0.04, 0.16, 0.28].map((x) => <rect key={x} x={w * x} y={-h * 0.22} width={w * 0.08} height={h * 0.18} fill={main} opacity={0.35 + x} />)}
      <path d={`M${-w * 0.3} ${h * 0.1} H${w * 0.3} L${w * 0.34} ${h * 0.18} H${-w * 0.34} Z`} fill="#f6f2ea" stroke="#b8b2a6" strokeWidth="0.6" />
      <rect x={-w * 0.34} y={h * 0.18} width={w * 0.68} height={h * 0.2} fill={dark} />
      <rect x={-w * 0.34} y={h * 0.18} width={w * 0.68} height={h * 0.05} fill="#000000" opacity="0.18" />
    </g>
  );
};

const Stage = ({ w, h }) => {
  const [left, right, top] = [-w / 2, w / 2, -h / 2];
  const truss = (x, y, width, height) => {
    const across = width > height;
    const n = Math.max(3, Math.round((across ? width / height : height / width)));
    const marks = Array.from({ length: n }, (_, i) =>
      across ? `M${x + (i * width) / n} ${y + height} L${x + ((i + 0.5) * width) / n} ${y} L${x + ((i + 1) * width) / n} ${y + height}` : `M${x} ${y + (i * height) / n} L${x + width} ${y + ((i + 0.5) * height) / n} L${x} ${y + ((i + 1) * height) / n}`
    ).join(" ");
    return <g fill="none" stroke="#8b959b" strokeWidth="0.9"><rect x={x} y={y} width={width} height={height} fill="#ccd3d7" /><path d={marks} /></g>;
  };
  const pole = Math.min(w * 0.05, 8);
  const lights = ["#ff5d7a", "#ffd24a", "#5fd0ff", "#b18bff"];
  return (
    <g>
      <Shadow w={w} h={h} />
      <rect x={left + pole} y={top + h * 0.1} width={w - 2 * pole} height={h * 0.6} fill="#1f2540" />
      <rect x={-w * 0.24} y={top + h * 0.2} width={w * 0.48} height={h * 0.34} rx="1.5" fill="#34408a" stroke="#0f1428" strokeWidth="1" />
      <path d={`M${-w * 0.24} ${top + h * 0.44} Q${-w * 0.1} ${top + h * 0.28} 0 ${top + h * 0.4} T${w * 0.24} ${top + h * 0.32} V${top + h * 0.54} H${-w * 0.24} Z`} fill="#e05a9a" opacity="0.85" />
      {lights.map((color, i) => {
        const x = left + w * (0.2 + i * 0.2);
        return <path key={color} d={`M${x} ${top + h * 0.12} L${x - w * 0.07} ${top + h * 0.68} H${x + w * 0.07} Z`} fill={color} opacity="0.28" />;
      })}
      {truss(left, top + h * 0.06, pole, h * 0.74)}
      {truss(right - pole, top + h * 0.06, pole, h * 0.74)}
      {truss(left, top, w, Math.min(h * 0.12, 10))}
      {lights.map((color, i) => <circle key={color} cx={left + w * (0.2 + i * 0.2)} cy={top + h * 0.14} r={Math.min(h * 0.045, 4)} fill={color} stroke={INK} strokeWidth="0.6" />)}
      <path d={`M${left + pole * 0.6} ${top + h * 0.68} H${right - pole * 0.6} L${right} ${top + h * 0.8} H${left} Z`} fill="#b78a5a" />
      <rect x={left} y={top + h * 0.8} width={w} height={h * 0.15} fill="#6f4f31" />
      {[0.12, 0.3, 0.5, 0.7, 0.88].map((x) => <path key={x} d={`M${left + w * x} ${top + h * 0.8} v${h * 0.15}`} stroke="#54391f" strokeWidth="0.8" />)}
      {[-0.36, 0.36].map((x) => (
        <g key={x} transform={`translate(${w * x} ${top + h * 0.55})`}>
          <rect x={-w * 0.035} y="0" width={w * 0.07} height={h * 0.2} fill="#14171d" />
          <circle cy={h * 0.06} r={Math.min(w * 0.022, h * 0.04)} fill="#59616b" />
          <circle cy={h * 0.14} r={Math.min(w * 0.026, h * 0.05)} fill="#59616b" />
        </g>
      ))}
    </g>
  );
};

const Cabins = ({ w, h }) => {
  const count = Math.max(2, Math.min(6, Math.round(w / (h * 0.55))));
  const step = w / count;
  return (
    <g>
      <Shadow w={w} h={h} />
      {Array.from({ length: count }, (_, i) => {
        const [x, wide] = [-w / 2 + i * step + step * 0.06, step * 0.88];
        return (
          <g key={i}>
            <rect x={x} y={-h * 0.3} width={wide} height={h * 0.76} fill={i % 2 ? "#2a8f87" : "#2f7fa8"} />
            <rect x={x + wide * 0.8} y={-h * 0.3} width={wide * 0.2} height={h * 0.76} fill="#000000" opacity="0.18" />
            <rect x={x + wide * 0.14} y={-h * 0.16} width={wide * 0.58} height={h * 0.58} rx="1" fill="#eaf5f3" />
            <circle cx={x + wide * 0.62} cy={h * 0.14} r={Math.max(0.7, wide * 0.04)} fill={INK} />
            <path d={`M${x + wide * 0.26} ${-h * 0.08} h${wide * 0.34}`} stroke="#7aa9a4" strokeWidth="1" />
            <path d={`M${x - wide * 0.05} ${-h * 0.3} L${x + wide * 0.08} ${-h * 0.46} H${x + wide * 0.92} L${x + wide * 1.05} ${-h * 0.3} Z`} fill="#dfe9e7" stroke="#8fa9a6" strokeWidth="0.6" />
          </g>
        );
      })}
    </g>
  );
};

const Kiosk = ({ w, h, medical }) => {
  const color = medical ? "#2c9462" : "#2d5fa8";
  return (
    <g>
      <Shadow w={w} h={h} />
      <rect x={-w * 0.4} y={-h * 0.16} width={w * 0.8} height={h * 0.62} fill="#fbf8f1" stroke="#c4bda9" strokeWidth="0.8" />
      <rect x={-w * 0.32} y={-h * 0.06} width={w * 0.64} height={h * 0.26} fill="#44525c" />
      <rect x={-w * 0.36} y={h * 0.2} width={w * 0.72} height={h * 0.07} fill="#d8b27e" />
      <path d={`M${-w * 0.48} ${-h * 0.12} L${-w * 0.36} ${-h * 0.42} H${w * 0.36} L${w * 0.48} ${-h * 0.12} Z`} fill={color} />
      <path d={`M${w * 0.05} ${-h * 0.42} H${w * 0.36} L${w * 0.48} ${-h * 0.12} H${w * 0.08} Z`} fill="#000000" opacity="0.14" />
      <circle cy={-h * 0.27} r={Math.min(w, h) * 0.15} fill="#ffffff" />
      {medical
        ? <path d={`M0 ${-h * 0.27 - Math.min(w, h) * 0.09} v${Math.min(w, h) * 0.18} M${-Math.min(w, h) * 0.09} ${-h * 0.27} h${Math.min(w, h) * 0.18}`} stroke={color} strokeWidth={Math.min(w, h) * 0.06} />
        : <path d={`M0 ${-h * 0.27 - Math.min(w, h) * 0.08} v0.1 M0 ${-h * 0.27 - Math.min(w, h) * 0.02} v${Math.min(w, h) * 0.1}`} stroke={color} strokeWidth={Math.min(w, h) * 0.055} strokeLinecap="round" />}
    </g>
  );
};

const Gate = ({ w, h, text, color }) => {
  const pillar = Math.min(w * 0.14, 12);
  const board = Math.min(h * 0.42, 30);
  const size = Math.min(board * 0.62, (w * 1.45) / Math.max(text.length, 4));
  return (
    <g>
      <ellipse cy={h * 0.46} rx={w * 0.52} ry="4" fill="#1d3320" opacity="0.18" />
      {[-w / 2, w / 2 - pillar].map((x) => (
        <g key={x}>
          <rect x={x} y={-h * 0.42} width={pillar} height={h * 0.88} fill="#f1e3c4" stroke="#b9a274" strokeWidth="0.8" />
          <rect x={x + pillar * 0.7} y={-h * 0.42} width={pillar * 0.3} height={h * 0.88} fill="#000000" opacity="0.12" />
          <path d={`M${x + pillar / 2} ${-h * 0.42} v${-h * 0.34}`} stroke={INK} strokeWidth="1" />
          <path d={`M${x + pillar / 2} ${-h * 0.76} l${pillar * 1.1} ${h * 0.08} l${-pillar * 1.1} ${h * 0.08} Z`} fill={color} />
        </g>
      ))}
      <rect x={-w / 2 - 3} y={-h * 0.44} width={w + 6} height={board} rx="2.5" fill={color} stroke="#ffffff" strokeWidth="1.6" />
      <text y={-h * 0.44 + board / 2 + size * 0.36} fontSize={size} fontWeight="800" textAnchor="middle" fill="#ffffff" fontFamily="var(--font)">{text}</text>
    </g>
  );
};

const Wheel = ({ w, h }) => {
  const r = Math.min(w, h) * 0.42;
  const cabins = 10;
  return (
    <g>
      <Shadow w={r * 2} h={h} />
      <path d={`M0 ${-h * 0.06} L${-r * 0.55} ${h * 0.46} M0 ${-h * 0.06} L${r * 0.55} ${h * 0.46}`} stroke="#5d6a73" strokeWidth={r * 0.08} strokeLinecap="round" />
      <g transform={`translate(0 ${-h * 0.06})`} fill="none" stroke="#c7433c" strokeWidth={r * 0.045}>
        <circle r={r} /><circle r={r * 0.82} strokeWidth={r * 0.025} />
        {Array.from({ length: cabins }, (_, i) => {
          const a = (i * 2 * Math.PI) / cabins;
          return <path key={i} d={`M0 0 L${Math.cos(a) * r} ${Math.sin(a) * r}`} strokeWidth={r * 0.02} stroke="#8a979f" />;
        })}
        {Array.from({ length: cabins }, (_, i) => {
          const a = (i * 2 * Math.PI) / cabins;
          return <rect key={i} x={Math.cos(a) * r - r * 0.1} y={Math.sin(a) * r - r * 0.03} width={r * 0.2} height={r * 0.19} rx={r * 0.05} fill={CLOTH[i % CLOTH.length][0]} stroke={INK} strokeWidth="0.5" />;
        })}
        <circle r={r * 0.1} fill="#f0c23b" stroke="none" />
      </g>
    </g>
  );
};

const Castle = ({ w, h }) => {
  const tower = w * 0.17;
  return (
    <g>
      <Shadow w={w} h={h} />
      <rect x={-w * 0.4} y={-h * 0.12} width={w * 0.8} height={h * 0.46} fill="#f2b632" />
      <path d={`M${-w * 0.4} ${-h * 0.12} ${Array.from({ length: 7 }, () => `v${-h * 0.08} h${w * 0.0571} v${h * 0.08} h${w * 0.0571}`).join(" ")} Z`} fill="#f2b632" />
      <path d={`M${-w * 0.16} ${h * 0.34} V${h * 0.08} A${w * 0.16} ${h * 0.16} 0 0 1 ${w * 0.16} ${h * 0.08} V${h * 0.34} Z`} fill="#7a3f9a" />
      {[-w * 0.46, w * 0.46 - tower].map((x, i) => (
        <g key={x}>
          <rect x={x} y={-h * 0.26} width={tower} height={h * 0.66} rx={tower * 0.3} fill={i ? "#3a86c8" : "#d8473f"} />
          <path d={`M${x - tower * 0.12} ${-h * 0.24} L${x + tower / 2} ${-h * 0.5} L${x + tower * 1.12} ${-h * 0.24} Z`} fill={i ? "#d8473f" : "#3a86c8"} />
        </g>
      ))}
      <rect x={-w * 0.46} y={h * 0.32} width={w * 0.92} height={h * 0.13} rx={h * 0.06} fill="#5bb56b" />
      {[-0.28, 0.28].map((x) => <circle key={x} cx={w * x} cy={h * 0.12} r={Math.min(w, h) * 0.055} fill="#ffffff" opacity="0.85" />)}
    </g>
  );
};

const CARS = ["#d6453d", "#3a78b5", "#f2f2f0", "#e0a92c", "#4c5560", "#3f9471"];
const Parking = ({ w, h }) => {
  const upright = h > w;
  const [length, across] = upright ? [h, w] : [w, h];
  const bays = Math.max(2, Math.floor(length / 20));
  const bay = length / bays;
  const [carW, carL] = [bay * 0.62, Math.min(across * 0.36, bay * 1.25)];
  return (
    <g>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx="3" fill="#6d747a" stroke="#dfe3e4" strokeWidth="1.5" />
      <g transform={upright ? "rotate(90)" : undefined}>
        {Array.from({ length: bays }, (_, i) => [-1, 1].map((side) => {
          const x = -length / 2 + (i + 0.5) * bay;
          const y = side * (across / 2 - carL / 2 - 3);
          const taken = (i * 5 + (side > 0 ? 3 : 0)) % 4 !== 0;
          return (
            <g key={`${i}${side}`}>
              {i > 0 && <path d={`M${x - bay / 2} ${side * (across / 2 - 1)} V${side * (across / 2 - carL - 5)}`} stroke="#f4f4ee" strokeWidth="1" />}
              {taken && (
                <g transform={`translate(${x} ${y})`}>
                  <rect x={-carW / 2} y={-carL / 2} width={carW} height={carL} rx={carW * 0.28} fill={CARS[(i * 3 + (side > 0 ? 1 : 0)) % CARS.length]} stroke="#2a2f34" strokeWidth="0.5" />
                  <rect x={-carW * 0.36} y={-carL * 0.24} width={carW * 0.72} height={carL * 0.18} rx="1" fill="#26343c" />
                  <rect x={-carW * 0.34} y={carL * 0.2} width={carW * 0.68} height={carL * 0.13} rx="1" fill="#26343c" />
                </g>
              )}
            </g>
          );
        }))}
      </g>
    </g>
  );
};

const FoodCourt = ({ w, h, cloth }) => (
  <g>
    <Marquee w={w * 0.52} h={h * 0.9} x={-w * 0.23} cloth={cloth} />
    {[[0.16, -0.22], [0.36, -0.22], [0.16, 0.2], [0.36, 0.2]].map(([x, y]) => (
      <g key={`${x}${y}`} transform={`translate(${w * x} ${h * y})`}>
        <ellipse cy={h * 0.09} rx={w * 0.09} ry={h * 0.05} fill="#1d3320" opacity="0.2" />
        <rect x={-w * 0.075} y={-h * 0.02} width={w * 0.15} height={h * 0.05} fill="#b98754" />
        <rect x={-w * 0.085} y={h * 0.06} width={w * 0.17} height={h * 0.035} fill="#8d6238" />
        <path d={`M0 ${-h * 0.02} V${-h * 0.13}`} stroke={INK} strokeWidth="0.8" />
        <path d={`M${-w * 0.08} ${-h * 0.09} Q0 ${-h * 0.24} ${w * 0.08} ${-h * 0.09} Z`} fill={cloth[0]} />
      </g>
    ))}
  </g>
);
const Marquee = ({ w, h, x, cloth }) => <g transform={`translate(${x} 0)`}><Tent w={w} h={h} cloth={cloth} /></g>;

/** Several of the same thing side by side, for long shapes such as a row of stalls. */
const Row = ({ w, h, Unit, ...props }) => {
  const [columns, rows] = [Math.max(1, Math.round(w / Math.max(h, 30) / 1.3)), Math.max(1, Math.round(h / Math.max(w, 40)))];
  const [uw, uh] = [w / columns, h / rows];
  return Array.from({ length: columns * rows }, (_, i) => (
    <g key={i} transform={`translate(${-w / 2 + ((i % columns) + 0.5) * uw} ${-h / 2 + (Math.floor(i / columns) + 0.5) * uh})`}><Unit w={uw * 0.96} h={uh * 0.96} {...props} /></g>
  ));
};

/** The drawing for a place, chosen by its type and the words in its name. */
export const PlaceArt = memo(function PlaceArt({ type, label, w, h, indoor }) {
  const name = label.toLowerCase();
  const cloth = CLOTH[hashOf(label) % CLOTH.length];
  if (type === "stage") return <Stage w={w} h={h} />;
  if (type === "restroom") return <Cabins w={w} h={h} />;
  if (type === "entry") return <Gate w={w} h={h} text={label || "Entry"} color="#23804a" />;
  if (type === "exit") return <Gate w={w} h={h} text={label || "Exit"} color="#b83a32" />;
  if (type === "help") return <Kiosk w={w} h={h} medical={/aid|medic|doctor|ambulance/.test(name)} />;
  if (type === "game") return /wheel|ride/.test(name) ? <Wheel w={w} h={h} /> : <Castle w={w} h={h} />;
  if (/parking/.test(name)) return <Parking w={w} h={h} />;
  if (type === "food" && !indoor && w > 110 && h > 60) return <FoodCourt w={w} h={h} cloth={cloth} />;
  return <Row w={w} h={h} Unit={indoor ? Booth : Tent} cloth={cloth} />;
});

const PINS = {
  stage: [FaMusic, "#c81d64"], restroom: [FaRestroom, "#0b6e75"], food: [FaUtensils, "#d9730d"], help: [FaInfo, "#2d5fa8"],
  game: [FaPuzzlePiece, "#8a45b0"], stall: [FaStore, "#b5472f"], entry: [FaSignInAlt, "#23804a"], exit: [FaSignOutAlt, "#b83a32"], other: [FaMapMarkerAlt, "#56646b"],
};
/** The icon and colour that stand for a place, by its type and name. */
export const pinOf = (type, label = "") => {
  if (type === "help" && /aid|medic|doctor|ambulance/i.test(label)) return [FaPlus, "#2c9462"];
  if (type === "other" && /parking/i.test(label)) return [FaParking, "#4b6a8a"];
  if (type === "other" && /lounge|vip/i.test(label)) return [FaCouch, "#7a6233"];
  return PINS[type] || PINS.other;
};

/** Small round icon used in lists and on the map. */
export function PlaceIcon({ type, label, size = 26 }) {
  const [Icon, color] = pinOf(type, label);
  return (
    <svg className="place-icon" width={size} height={size} viewBox="0 0 26 26" aria-hidden="true">
      <circle cx="13" cy="13" r="13" fill={color} />
      <Icon x="6.5" y="6.5" size={13} color="#ffffff" />
    </svg>
  );
}

export function Pin({ type, label, size }) {
  const [Icon, color] = pinOf(type, label);
  const r = size / 2;
  return (
    <g pointerEvents="none">
      <path d={`M0 0 C${-r * 0.35} ${-r * 0.7} ${-r} ${-r * 1.1} ${-r} ${-r * 1.75} A${r} ${r} 0 1 1 ${r} ${-r * 1.75} C${r} ${-r * 1.1} ${r * 0.35} ${-r * 0.7} 0 0 Z`} fill={color} stroke="#ffffff" strokeWidth={r * 0.14} />
      <Icon x={-r * 0.55} y={-r * 2.3} size={r * 1.1} color="#ffffff" />
    </g>
  );
}

const LEAVES = [["#4f8f3f", "#6fae52", "#93c86b"], ["#3f8452", "#5ba268", "#82c085"], ["#6a9a34", "#8ab84a", "#aed069"]];
export const Tree = memo(function Tree({ size, seed }) {
  const [dark, mid, light] = LEAVES[seed % LEAVES.length];
  const r = size / 2;
  if (seed % 7 === 3) {
    return (
      <g>
        <ellipse cx={r * 0.15} cy={r * 0.86} rx={r * 0.7} ry={r * 0.2} fill="#1d3320" opacity="0.25" />
        <rect x={-r * 0.09} y={r * 0.5} width={r * 0.18} height={r * 0.38} fill="#7a5533" />
        {[0.6, 0.1, -0.4].map((y, i) => <path key={y} d={`M0 ${r * (y - 0.85)} L${r * (0.72 - i * 0.14)} ${r * y} H${-r * (0.72 - i * 0.14)} Z`} fill={[dark, mid, mid][i]} />)}
        <path d={`M0 ${-r * 1.25} L0 ${r * 0.6} L${-r * 0.7} ${r * 0.6} Z`} fill={light} opacity="0.25" />
      </g>
    );
  }
  return (
    <g>
      <ellipse cx={r * 0.18} cy={r * 0.86} rx={r * 0.8} ry={r * 0.22} fill="#1d3320" opacity="0.25" />
      <path d={`M${-r * 0.1} ${r * 0.9} L${-r * 0.07} ${r * 0.1} H${r * 0.07} L${r * 0.11} ${r * 0.9} Z`} fill="#7a5533" />
      <circle cx={-r * 0.4} cy={r * 0.02} r={r * 0.46} fill={dark} />
      <circle cx={r * 0.42} cy={r * 0.04} r={r * 0.44} fill={dark} />
      <circle cy={-r * 0.32} r={r * 0.62} fill={mid} />
      <circle cx={-r * 0.36} cy={-r * 0.12} r={r * 0.34} fill={mid} />
      <circle cx={-r * 0.2} cy={-r * 0.48} r={r * 0.3} fill={light} opacity="0.8" />
      <circle cx={r * 0.26} cy={-r * 0.12} r={r * 0.17} fill={light} opacity="0.45" />
    </g>
  );
});

/** Something in the way: a striped barricade when long, stacked crates when not. */
export const Barrier = memo(function Barrier({ w, h }) {
  const upright = h > w;
  const [length, across] = upright ? [h, w] : [w, h];
  if (length / across > 1.9) {
    const [n, tall] = [Math.max(3, Math.round(length / 9)), Math.max(across, 8)];
    return (
      <g transform={upright ? "rotate(90)" : undefined}>
        <rect x={-length / 2} y={tall * 0.3} width={length} height={tall * 0.35} fill="#1d3320" opacity="0.2" />
        <rect x={-length / 2} y={-tall / 2} width={length} height={tall * 0.8} rx="1.2" fill="#ffffff" stroke="#7d2b16" strokeWidth="0.8" />
        {Array.from({ length: n }, (_, i) => {
          const [x, step] = [-length / 2 + (i * length) / n, length / n];
          return <path key={i} d={`M${x} ${tall * 0.3} L${x + step * 0.45} ${-tall / 2} H${x + step * 0.95} L${x + step * 0.5} ${tall * 0.3} Z`} fill="#dd4a22" />;
        })}
      </g>
    );
  }
  return (
    <g>
      <ellipse cx={w * 0.06} cy={h * 0.45} rx={w * 0.6} ry={h * 0.16} fill="#1d3320" opacity="0.25" />
      <rect x={-w / 2} y={-h * 0.34} width={w} height={h * 0.84} fill="#a77a48" stroke="#6b4a25" strokeWidth="0.8" />
      <path d={`M${-w / 2} ${-h * 0.34} L${-w * 0.38} ${-h / 2} H${w * 0.38} L${w / 2} ${-h * 0.34} Z`} fill="#c99a63" stroke="#6b4a25" strokeWidth="0.8" />
      <path d={`M${-w / 2} ${h * 0.08} H${w / 2} M${-w * 0.4} ${-h * 0.28} L${w * 0.4} ${h * 0.44} M${w * 0.4} ${-h * 0.28} L${-w * 0.4} ${h * 0.44}`} stroke="#6b4a25" strokeWidth="1" />
    </g>
  );
});
