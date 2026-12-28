import { useState } from "react";
import "./VenueDemo.css";

const STALLS = [90, 170, 250, 370, 450, 530].flatMap((x) => [160, 280].map((y) => ({ x, y })));
const PLACES = [
  { id: "stage", label: "Main stage", x: 220, y: 20, w: 260, h: 90, route: "80,390 80,365 345,365 345,112" },
  { id: "restrooms", label: "Restrooms", x: 500, y: 20, w: 120, h: 90, route: "80,390 80,365 345,365 345,135 560,135 560,112" },
  { id: "food", label: "Food court", x: 430, y: 392, w: 190, h: 72, route: "80,390 80,365 525,365 525,390" },
  { id: "help", label: "Help desk", x: 220, y: 392, w: 160, h: 72, route: "80,390 80,365 300,365 300,390" },
];

/** A small sample venue: choose a place and the walking route to it is drawn. */
function VenueDemo() {
  const [chosen, setChosen] = useState("stage");
  const target = PLACES.find(({ id }) => id === chosen);
  const [endX, endY] = target.route.split(" ").pop().split(",").map(Number);

  return (
    <figure className="venue-demo">
      <svg viewBox="0 0 640 484" role="img" aria-label={`Sample venue map with the route from the entry to the ${target.label.toLowerCase()}`}>
        <rect width="640" height="484" rx="10" fill="#ffffff" />
        {STALLS.map(({ x, y }) => <rect key={`${x}-${y}`} x={x} y={y} width="70" height="60" rx="3" className="demo-stall" />)}
        {PLACES.map(({ id, label, x, y, w, h }) => (
          <g key={id} className={`demo-place ${id === chosen ? "is-chosen" : ""}`} onClick={() => setChosen(id)}>
            <rect x={x} y={y} width={w} height={h} rx="3" />
            <text x={x + w / 2} y={y + h / 2 + 8}>{label}</text>
          </g>
        ))}
        <rect x="20" y="392" width="120" height="72" rx="3" fill="#ffb71b" />
        <text x="80" y="436" className="demo-entry">Entry</text>
        <polyline key={chosen} points={target.route} pathLength="1" className="demo-route" />
        <circle cx="80" cy="390" r="9" fill="#ffffff" stroke="#c81d64" strokeWidth="5" />
        <circle key={`${chosen}-end`} cx={endX} cy={endY} r="11" className="demo-end" />
      </svg>
      <figcaption>
        <span id="demo-label">Sample map. Take me to the</span>
        <span className="row" role="group" aria-labelledby="demo-label">
          {PLACES.map(({ id, label }) => (
            <button key={id} type="button" className="chip" aria-pressed={id === chosen} onClick={() => setChosen(id)}>{label}</button>
          ))}
        </span>
      </figcaption>
    </figure>
  );
}

export default VenueDemo;
