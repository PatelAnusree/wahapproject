import { useState } from "react";
import { KIND_LABELS, PLACE_STYLES, featureName } from "../render/theme";
import { rotateShape, shapePoints } from "../shared/geometry";
import { SHAPES_BY_KIND, convertFeature, setPlaceType } from "./features";
import { SELECT } from "./useMapTools";

const SHAPE_LABELS = { rect: "Rectangle", polygon: "Free shape", polyline: "Line" };
const RECT_SIDES = ["Top", "Right", "Bottom", "Left"];

const drawingHint = (tool) => {
  if (tool.mode === "scale") return "Drag along something whose real length you know, such as a wall.";
  if (tool.shape === "rect") {
    return tool.kind === "place" ? "Drag on the map to draw it, or tap for a standard size." : "Drag on the map to draw it.";
  }
  return tool.shape === "polygon"
    ? "Tap each corner. Tap the first corner again to finish."
    : "Tap each point along the line. Tap the last point again to finish.";
};

export function ToolPanel({ tools }) {
  const { tool, setTool, drawing, finishOutline, undoPoint } = tools;
  const [placeType, setType] = useState("stall");
  const drawingMode = tool.mode === "draw";
  const start = (kind, shape = SHAPES_BY_KIND[kind][0], type = placeType) =>
    setTool({ mode: "draw", kind, shape, placeType: type });

  return (
    <section className="fp-section">
      <h4>Add to the map</h4>
      <div className="fp-buttons">
        <button type="button" className="fp-secondary" aria-pressed={tool.mode === "select"} onClick={() => setTool(SELECT)}>
          Select
        </button>
        {Object.entries(KIND_LABELS).map(([kind, label]) => (
          <button key={kind} type="button" className="fp-secondary" aria-pressed={drawingMode && tool.kind === kind} onClick={() => start(kind)}>
            {label}
          </button>
        ))}
      </div>

      {drawingMode && tool.kind === "place" && (
        <label>
          Type of place
          <select
            className="map-input"
            value={placeType}
            onChange={(e) => {
              setType(e.target.value);
              start("place", tool.shape, e.target.value);
            }}
          >
            {Object.entries(PLACE_STYLES).map(([type, { label }]) => (
              <option key={type} value={type}>{label}</option>
            ))}
          </select>
        </label>
      )}
      {drawingMode && SHAPES_BY_KIND[tool.kind].length > 1 && (
        <div className="fp-buttons" role="group" aria-label="Shape">
          {SHAPES_BY_KIND[tool.kind].map((shape) => (
            <button key={shape} type="button" className="fp-secondary" aria-pressed={tool.shape === shape} onClick={() => start(tool.kind, shape)}>
              {SHAPE_LABELS[shape]}
            </button>
          ))}
        </div>
      )}
      {tool.mode !== "select" && <p className="fp-help">{drawingHint(tool)}</p>}
      {drawing?.type === "outline" && (
        <div className="fp-buttons">
          <button type="button" className="fp-secondary is-primary" onClick={() => finishOutline()}>Finish shape</button>
          <button type="button" className="fp-secondary" onClick={undoPoint}>Remove last point</button>
        </div>
      )}
    </section>
  );
}

const NumberField = ({ label, value, min, max, onChange }) => {
  const [text, setText] = useState(null); // Local while typing, so "1" on the way to "120" is not applied.
  const apply = () => {
    const number = Number(text);
    if (text !== null && text.trim() && Number.isFinite(number)) onChange(Math.min(Math.max(number, min), max));
    setText(null);
  };
  return (
    <label>
      {label}
      <input
        type="number"
        className="map-input"
        min={min}
        max={max}
        value={text ?? Math.round(value * 10) / 10}
        onChange={(e) => setText(e.target.value)}
        onBlur={apply}
        onKeyDown={(e) => e.key === "Enter" && apply()}
      />
    </label>
  );
};

export function SelectionPanel({ tools, features, onDuplicate }) {
  const { selected, change, removeSelected, activePoint } = tools;
  if (!selected) return null;
  const { shape, kind } = selected;
  const update = (values, key) => change(selected, { ...selected, ...values }, key && `${key}:${selected.id}`);
  const reshape = (values) => update({ shape: { ...shape, ...values } });
  const rotate = (degrees) => update({ shape: rotateShape(shape, degrees) });
  const sides = kind === "place" ? shapePoints(shape).length : 0;

  return (
    <section className="fp-section" aria-label="Selected shape">
      <h4>{featureName(selected)}</h4>
      {kind === "place" && (
        <>
          <label>
            Name
            <input
              type="text"
              className="map-input"
              maxLength={80}
              value={selected.label}
              onChange={(e) => update({ label: e.target.value }, "label")}
            />
          </label>
          <label>
            Type
            <select className="map-input" value={selected.placeType} onChange={(e) => change(selected, setPlaceType(selected, e.target.value))}>
              {Object.entries(PLACE_STYLES).map(([type, { label }]) => (
                <option key={type} value={type}>{label}</option>
              ))}
            </select>
          </label>
          {selected.entrance ? (
            <>
              <label>
                Entrance side
                <select
                  className="map-input"
                  value={selected.entrance.edge}
                  onChange={(e) => update({ entrance: { ...selected.entrance, edge: Number(e.target.value) } })}
                >
                  {Array.from({ length: sides }, (_, i) => (
                    <option key={i} value={i}>{shape.type === "rect" ? RECT_SIDES[i] : `Side ${i + 1}`}</option>
                  ))}
                </select>
              </label>
              <label>
                Entrance position
                <input
                  type="range"
                  min="0.1"
                  max="0.9"
                  step="0.05"
                  value={selected.entrance.offset}
                  onChange={(e) => update({ entrance: { ...selected.entrance, offset: Number(e.target.value) } }, "offset")}
                />
              </label>
            </>
          ) : (
            <p className="fp-help">People walk through this, so it needs no entrance side.</p>
          )}
        </>
      )}

      {kind === "ground" && (
        <label>
          Surface
          <select className="map-input" value={selected.surface || "grass"} onChange={(e) => update({ surface: e.target.value })}>
            <option value="grass">Grass</option>
            <option value="paving">Paving</option>
            <option value="water">Water</option>
          </select>
        </label>
      )}
      {kind === "obstacle" && (
        <label>
          Drawn as
          <select className="map-input" value={selected.look || "barrier"} onChange={(e) => update({ look: e.target.value })}>
            <option value="barrier">Barrier or crates</option>
            <option value="tree">Tree</option>
          </select>
        </label>
      )}
      {(kind === "obstacle" || kind === "place") && (
        <div className="fp-buttons">
          <button type="button" className="fp-secondary" onClick={() => change(selected, convertFeature(selected, features))}>
            {kind === "place" ? "This is an obstacle" : "This is a stall or place"}
          </button>
        </div>
      )}

      {shape.type === "rect" && (
        <div className="fp-row" key={selected.id}>
          <NumberField label="Width" value={shape.w} min={10} max={1000} onChange={(w) => reshape({ w })} />
          <NumberField label="Height" value={shape.h} min={10} max={1000} onChange={(h) => reshape({ h })} />
          <NumberField label="Angle°" value={shape.rotation} min={0} max={359} onChange={(rotation) => reshape({ rotation: Math.round(rotation) })} />
        </div>
      )}
      {shape.type === "polyline" && (
        <NumberField key={selected.id} label="Line width" value={shape.thickness} min={1} max={200} onChange={(thickness) => reshape({ thickness })} />
      )}
      {shape.type !== "rect" && (
        <p className="fp-help">Drag a dot to move it. Drag a small dot between two others to add a point.</p>
      )}

      <div className="fp-buttons">
        <button type="button" className="fp-secondary" onClick={() => rotate(-15)} aria-label="Rotate left 15 degrees">↺ 15°</button>
        <button type="button" className="fp-secondary" onClick={() => rotate(15)} aria-label="Rotate right 15 degrees">↻ 15°</button>
        <button type="button" className="fp-secondary" onClick={onDuplicate}>Duplicate</button>
        <button type="button" className="fp-secondary is-danger" onClick={removeSelected}>
          {activePoint === null ? "Delete" : "Delete point"}
        </button>
      </div>
    </section>
  );
}

export function IssuesPanel({ issues, onSelect }) {
  if (!issues.length) return null;
  return (
    <section className="fp-section" aria-label="To fix">
      <h4>To fix before publishing ({issues.length})</h4>
      <ul className="fp-issues">
        {issues.slice(0, 50).map(({ id, text }, i) => (
          <li key={`${id}-${i}`}><button type="button" onClick={() => onSelect(id)}>{text}</button></li>
        ))}
      </ul>
    </section>
  );
}

export function ScalePanel({ metersPerUnit, map, line, onMeasure, onSave, onCancel }) {
  const [meters, setMeters] = useState("");
  const size = (units) => (units * metersPerUnit).toFixed(1);

  if (line) {
    return (
      <form
        className="fp-section"
        onSubmit={(e) => {
          e.preventDefault();
          onSave(Number(meters) / line.length);
          setMeters("");
        }}
      >
        <h4>Real distances</h4>
        <label>
          Real length of the line, in metres
          <input type="number" className="map-input" min="0.1" max="10000" step="any" required autoFocus value={meters} onChange={(e) => setMeters(e.target.value)} />
        </label>
        <div className="fp-buttons">
          <button type="submit" className="fp-secondary is-primary">Save scale</button>
          <button type="button" className="fp-secondary" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    );
  }
  return (
    <section className="fp-section">
      <h4>Real distances</h4>
      <p className="fp-help">
        {metersPerUnit
          ? `The whole map is about ${size(map.width)} × ${size(map.height)} metres.`
          : "Not set yet. Visitors will only see walking distances once this is set."}
      </p>
      <button type="button" className="fp-secondary" onClick={onMeasure}>
        {metersPerUnit ? "Measure again" : "Set the scale"}
      </button>
    </section>
  );
}
