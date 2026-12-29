/**
 * Ready-made venue shapes for events without a floor plan, all in map units.
 * Each takes { count, stage } and returns null when it has no room, or:
 *   { width, height, base, slots, stageSlot, gateSlots }
 * `base` are the shapes under the places. A slot is { x, y, w, h, edge, path }: `edge` is the side
 * with the door (0 top, 1 right, 2 bottom, 3 left) and `path` leads from that door to a walkway.
 */
const W = 1000;
const line = (points, thickness, extra) => ({ kind: "corridor", shape: { type: "polyline", points, thickness }, ...extra });
const wall = (points) => ({ kind: "wall", shape: { type: "polyline", points, thickness: 7 } });
const spread = (count, from, to) => (count === 1 ? [(from + to) / 2] : Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1)));

const above = (x, bottom, to, w = 112, h = 108) => ({ x, y: bottom - h / 2, w, h, edge: 2, path: [[x, bottom], [x, to]] });
const below = (x, top, to, w = 112, h = 108) => ({ x, y: top + h / 2, w, h, edge: 0, path: [[x, top], [x, to]] });
const beside = (x, y, to, w = 112, h = 108) => {
  const right = to > x;
  const door = x + (right ? w / 2 : -w / 2);
  return { x, y, w, h, edge: right ? 1 : 3, path: [[door, y], [to, y]] };
};
const gate = (x, y, path) => ({ x, y, w: 92, h: 76, path });

/** A fenced fair: one wide street from gate to gate, with lanes of stalls below it when needed. */
const street = ({ count, stage }) => {
  const road = 300;
  const across = 6;
  const top = Math.min(stage ? 4 : 7, Math.ceil(count / 2));
  const first = Math.min(7, count - top);
  const rest = count - top - first;
  const lanes = Math.ceil(rest / across);
  const link = 560;
  const slots = spread(Math.max(top, 3), 110, stage ? 540 : 890).map((x) => above(x, 248, road));
  // The street's lower side leaves a gap for the way down to the lanes.
  const lowerX = lanes ? [110, 235, 360, 475, 645, 765, 885] : spread(Math.max(first, 3), 130, 870);
  slots.push(...lowerX.map((x) => below(x, 352, road, 106, 104)));
  const base = [line([[40, road], [W - 40, road]], 76)];
  let bottom = 456;
  for (let lane = 0; lane < lanes; lane += 1) {
    const y = bottom + 42;
    base.push(line([[link, lane ? y - 190 : road], [link, y]], 44), line([[70, y], [W - 70, y]], 44));
    slots.push(...[110, 235, 360, 475, 645, 765, 885].map((x) => below(x, y + 36, y, 106, 104)));
    bottom = y + 140;
  }
  const height = Math.round(bottom + 60);
  base.push(
    wall([[28, road - 44], [28, 28], [W - 28, 28], [W - 28, road - 44]]),
    wall([[28, road + 44], [28, height - 28], [W - 28, height - 28], [W - 28, road + 44]])
  );
  return {
    width: W, height, base, slots, stageSlot: { ...above(785, 248, road, 280, 176) },
    gateSlots: [gate(70, road), gate(W - 70, road)],
  };
};

/** A park: places around a circular walk, with a pond in the middle. */
const ring = ({ count, stage }) => {
  const [cx, cy, rx, ry] = [500, 372, 290, 168];
  const yAt = (x, side) => cy + side * ry * Math.sqrt(1 - ((x - cx) / rx) ** 2);
  const xAt = (y, side) => cx + side * rx * Math.sqrt(1 - ((y - cy) / ry) ** 2);
  const oval = (a, b, n) => Array.from({ length: n }, (_, i) => [cx + a * Math.cos((i * 2 * Math.PI) / n), cy + b * Math.sin((i * 2 * Math.PI) / n)]);
  const loop = oval(rx, ry, 56);
  const slots = [
    ...[-1, 1].flatMap((side) => [228, 516].map((y) => beside(cx + side * 402, y, xAt(y, side)))),
    ...[270, 385, 500, 615, 730].map((x) => below(x, 588, yAt(x, 1), 106, 104)),
    above(262, 160, yAt(262, -1)), above(738, 160, yAt(738, -1)),
    ...(stage ? [] : [above(500, 160, yAt(500, -1))]),
    below(385, 330, yAt(385, -1), 96, 88), below(615, 330, yAt(615, -1), 96, 88),
  ];
  if (count > slots.length - 1) return null;
  return {
    width: W, height: 730, slots, stageSlot: above(500, 172, yAt(500, -1), 270, 156),
    base: [line([...loop, loop[0]], 50), { kind: "ground", surface: "water", shape: { type: "polygon", points: oval(56, 40, 20) } }],
    gateSlots: [gate(64, cy, [[64, cy], [cx - rx, cy]]), gate(W - 64, cy, [[W - 64, cy], [cx + rx, cy]]), gate(500, 672, [[500, 672], [500, cy + ry]])],
  };
};

/** A concert: a big stage, open ground in front of it, and places down both sides. */
const arena = ({ count, stage }) => {
  if (!stage || count > 12) return null;
  const rows = Math.max(3, Math.ceil(count / 2) - 1);
  const height = 270 + (rows - 1) * 136 + 170;
  const foot = height - 40;
  const wide = height * 0.72;
  const edgeAt = (y) => 372 - (80 * (y - 215)) / (wide - 215); // the left edge of the ground above its widest part
  const slots = [-1, 1].flatMap((side) => {
    const at = (x) => 500 + side * (500 - x);
    const x = side < 0 ? 128 : 872;
    return [
      ...Array.from({ length: rows }, (_, i) => 270 + i * 136).map((y) => beside(x, y, at(y < wide ? edgeAt(y) + 24 : 396))),
      { ...beside(x, 116, at(238)), path: [[at(184), 116], [at(238), 116], [at(238), 270], [at(edgeAt(270) + 24), 270]] },
    ];
  });
  return {
    width: W, height, slots, stageSlot: above(500, 200, 236, 330, 172),
    base: [{ kind: "corridor", shape: { type: "polygon", points: [[372, 215], [628, 215], [708, wide], [640, foot], [360, foot], [292, wide]] } }],
    gateSlots: [gate(424, foot - 12), gate(576, foot - 12)],
  };
};

/** A garden: one winding path with places on both banks. */
const winding = ({ count, stage }) => {
  const curve = (x) => 350 + 105 * Math.cos(((x - 500) / 880) * 3 * Math.PI);
  const near = (x, pick) => pick(...[-62, -31, 0, 31, 62].map((d) => curve(x + d)));
  const columns = 6;
  const xs = spread(columns, 175, 825);
  const slots = [
    ...xs.filter((x) => !stage || Math.abs(x - 500) > 200).map((x) => above(x, near(x, Math.min) - 44, curve(x))),
    ...xs.map((x) => below(x, near(x, Math.max) + 44, curve(x))),
  ];
  if (count > slots.length) return null;
  const points = Array.from({ length: 60 }, (_, i) => 60 + (i * 880) / 59).map((x) => [x, curve(x)]);
  return {
    width: W, height: 680, slots, base: [line(points, 50)],
    stageSlot: above(500, 350, curve(500), 250, 168),
    gateSlots: [gate(62, curve(62)), gate(W - 62, curve(W - 62))],
  };
};

/** Indoors: a foyer that opens into the room with the stage. */
const hall = ({ count, stage }) => {
  const height = 600;
  const [top, bottom] = [152, height - 152];
  const slots = [
    ...(stage ? [105, 225, 345, 465] : spread(7, 105, 895)).map((x) => above(x, top, top + 30, 104, 104)),
    ...spread(7, 105, 895).map((x) => below(x, bottom, bottom - 30, 104, 104)),
  ];
  if (count > slots.length) return null;
  const room = [[32, 32], [W - 32, 32], [W - 32, height - 32], [32, height - 32]];
  return {
    width: W, height, slots, stageSlot: above(775, 196, 226, 330, 152),
    base: [
      { kind: "corridor", surface: "floor", shape: { type: "polygon", points: room } },
      wall([[28, 262], [28, 28], [W - 28, 28], [W - 28, 262]]),
      wall([[28, 338], [28, height - 28], [W - 28, height - 28], [W - 28, 338]]),
      ...(stage ? [wall([[562, 32], [562, 262]])] : []),
    ],
    gateSlots: [gate(76, 300), gate(W - 76, 300)],
  };
};

const LAYOUTS = { street, ring, arena, winding, hall };

/** Shapes that suit each type of event; the event itself decides which of them it gets. */
const SUITED = {
  music: ["arena", "ring"], concert: ["arena", "ring"], nightlife: ["arena", "hall"], sports: ["arena", "street"],
  fest: ["street", "winding", "ring"], festival: ["street", "winding", "ring"], community: ["ring", "winding"], wedding: ["winding", "ring"],
  exhibition: ["street", "winding"], food: ["street", "ring"], kids: ["winding", "ring"], "amusement-park": ["winding", "ring"],
  comedy: ["hall"], theatre: ["hall"], movies: ["hall"], conference: ["hall"], workshop: ["hall"],
};
const suitedTo = (type) => SUITED[String(type || "").toLowerCase().trim()] || ["ring", "street", "winding"];

module.exports = { LAYOUTS, suitedTo };
