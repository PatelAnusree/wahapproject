import { useRef, useState } from "react";
import {
  DEFAULT_PLACE_SIZE, DEFAULT_THICKNESS, GRID, clampPoint, createFeature, dragFeature, insertPoint,
  movePoint, newOverlap, removePoint, shapeProblem, snapPoint,
} from "./features";
import { rectBetween, resizeRect, rotationTowards } from "../shared/geometry";
import { featureName } from "../render/theme";

export const SELECT = { mode: "select" };
const NUDGE = { ArrowLeft: [-GRID, 0], ArrowRight: [GRID, 0], ArrowUp: [0, -GRID], ArrowDown: [0, GRID] };

/**
 * Turns pointer and keyboard input into map changes.
 * A drag is only a preview until it ends, so each drag is one undo step.
 */
export const useMapTools = ({ features, map, snap, commit, notify, onScaleLine, onPick }) => {
  const [tool, setToolState] = useState(SELECT);
  const [selectedId, setSelectedId] = useState(null);
  const [activePoint, setActivePoint] = useState(null);
  const [preview, setPreview] = useState(null); // The selected feature while it is dragged.
  const [drawing, setDrawing] = useState(null);
  const drag = useRef(null);

  const selected = features.find((feature) => feature.id === selectedId) || null;
  const place = (point) => clampPoint(snapPoint(point, snap), map);

  const stop = () => {
    drag.current = null;
    setPreview(null);
    setDrawing(null);
  };
  const select = (id) => {
    setSelectedId(id);
    setActivePoint(null);
  };
  const setTool = (next) => {
    stop();
    if (next.mode !== "select") select(null);
    setToolState(next);
  };

  /** Apply a change unless it breaks a rule. Returns whether it was applied. */
  const change = (before, after, mergeKey) => {
    const problem = shapeProblem(after.shape);
    if (problem) {
      notify(problem);
      return false;
    }
    const blocker = newOverlap(before, after, features);
    if (blocker) {
      notify(`That would overlap ${featureName(blocker)}.`);
      return false;
    }
    notify("");
    commit(before ? features.map((f) => (f.id === before.id ? after : f)) : [...features, after], mergeKey);
    return true;
  };

  const addShape = (shape) => {
    const feature = createFeature(tool.kind, shape, tool.placeType, features);
    if (change(null, feature)) {
      setTool(SELECT);
      select(feature.id);
    } else {
      stop();
    }
  };

  const finishOutline = (points = drawing?.points || []) => {
    if (points.length < (tool.shape === "polygon" ? 3 : 2)) {
      notify(tool.shape === "polygon" ? "Add at least three corners." : "Add at least two points.");
      return;
    }
    addShape(
      tool.shape === "polygon"
        ? { type: "polygon", points }
        : { type: "polyline", points, thickness: DEFAULT_THICKNESS[tool.kind] }
    );
  };

  const dragged = (point) => {
    const { type, feature, start, handle } = drag.current;
    if (type === "move") {
      return dragFeature(feature, point[0] - start[0], point[1] - start[1], map, snap);
    }
    const [name, a, b] = handle;
    if (name === "rotate") {
      return { ...feature, shape: { ...feature.shape, rotation: rotationTowards(feature.shape, point) } };
    }
    if (name === "size") return { ...feature, shape: resizeRect(feature.shape, a, b, place(point)) };
    return movePoint(feature, a, place(point));
  };

  const onDown = (point, target) => {
    if (tool.mode === "scale" || tool.shape === "rect") {
      const start = tool.mode === "scale" ? clampPoint(point, map) : place(point);
      drag.current = { type: "draw", start };
      return true;
    }
    if (tool.mode !== "select") return false;

    const handleName = target.closest("[data-handle]")?.dataset.handle;
    if (handleName && selected) {
      const [name, ...values] = handleName.split(":");
      const numbers = values.map(Number);
      if (name === "middle") {
        const feature = insertPoint(selected, numbers[0], place(point));
        drag.current = { type: "handle", handle: ["point", numbers[0] + 1], feature, before: selected, start: point };
      } else {
        drag.current = { type: "handle", handle: [name, ...numbers], feature: selected, before: selected, start: point };
      }
      return true;
    }

    // Large areas must be selected before they can be dragged, so moving the map stays easy.
    const feature = features.find((f) => f.id === target.closest("[data-feature]")?.dataset.feature);
    if (!feature || (feature.kind !== "place" && feature.id !== selectedId)) return false;
    drag.current = { type: "move", feature, before: feature, start: point };
    return true;
  };

  const onMove = (point) => {
    if (!drag.current) return;
    if (drag.current.type === "draw") {
      const { start } = drag.current;
      if (tool.mode === "scale") setDrawing({ type: "scale", start, end: clampPoint(point, map) });
      else setDrawing({ type: "rect", start, end: place(point) });
      return;
    }
    if (drag.current.type === "move") select(drag.current.feature.id);
    setPreview(dragged(point));
  };

  const onUp = (point, moved) => {
    const current = drag.current;
    if (!current) return;
    if (current.type === "draw") {
      const end = tool.mode === "scale" ? clampPoint(point, map) : place(point);
      stop();
      if (tool.mode === "scale") {
        const length = Math.hypot(end[0] - current.start[0], end[1] - current.start[1]);
        if (length < GRID) notify("Drag a longer line.");
        else onScaleLine({ start: current.start, end, length });
      } else if (moved) {
        addShape(rectBetween(current.start, end));
      } else if (tool.kind === "place") {
        const [x, y] = current.start;
        const size = DEFAULT_PLACE_SIZE;
        const shape = { type: "rect", x, y, w: size, h: size, rotation: 0 };
        addShape(dragFeature({ shape }, 0, 0, map, snap).shape);
      }
      return;
    }
    if (moved) {
      if (change(current.before, dragged(point)) && current.handle?.[0] === "point") setActivePoint(current.handle[1]);
    } else if (current.type === "move") {
      select(current.feature.id);
    } else if (current.handle[0] === "point" && current.feature === current.before) {
      setActivePoint(current.handle[1]);
    }
    stop();
  };

  const onTap = (point, target, scale) => {
    if (tool.mode === "select") {
      select(target.closest("[data-feature]")?.dataset.feature || null);
      return;
    }
    if (tool.mode === "pick") {
      setTool(SELECT);
      onPick(clampPoint(point, map));
      return;
    }
    if (tool.mode !== "draw") return;
    const points = drawing?.points || [];
    const isAt = (corner) => corner && Math.hypot(point[0] - corner[0], point[1] - corner[1]) <= 12 / scale;
    // Finish by pressing the first corner of an area, or the last point of a line, again.
    if (points.length > 1 && isAt(tool.shape === "polygon" ? points[0] : points[points.length - 1])) {
      finishOutline(points);
      return;
    }
    const next = place(point);
    if (isAt(points[points.length - 1])) return;
    setDrawing({ type: "outline", points: [...points, next], hover: null });
  };

  const onHover = (point) => {
    if (drawing?.type === "outline") setDrawing({ ...drawing, hover: place(point) });
  };

  const removeSelected = () => {
    if (!selected) return;
    if (activePoint !== null) {
      const smaller = removePoint(selected, activePoint);
      if (!smaller) notify("This shape needs all its remaining points.");
      else if (change(selected, smaller)) setActivePoint(null);
      return;
    }
    notify("");
    commit(features.filter((feature) => feature.id !== selected.id));
    select(null);
  };

  const undoPoint = () => {
    const points = drawing.points.slice(0, -1);
    setDrawing(points.length ? { ...drawing, points } : null);
  };

  /** Keys that work while the canvas has focus. Returns true if used. */
  const onKey = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    const outlining = drawing?.type === "outline";
    const actions = {
      Escape: () => (outlining ? stop() : tool.mode !== "select" ? setTool(SELECT) : select(null)),
      Enter: outlining && (() => finishOutline()),
      Backspace: outlining ? undoPoint : selected && removeSelected,
      Delete: selected && removeSelected,
    };
    let action = actions[event.key];
    if (!action && selected && NUDGE[event.key]) {
      const [dx, dy] = NUDGE[event.key];
      action = () => change(selected, dragFeature(selected, dx, dy, map, false), `nudge:${selected.id}`);
    }
    if (!action) return false;
    event.preventDefault();
    action();
    return true;
  };

  const shown = preview ? features.map((feature) => (feature.id === preview.id ? preview : feature)) : features;

  return {
    tool, setTool, selected, select, activePoint, drawing, shown, shownSelected: preview || selected,
    previewBlocked: preview && drag.current ? Boolean(newOverlap(drag.current.before, preview, features)) : false,
    change, removeSelected, finishOutline, undoPoint,
    handlers: { onDown, onMove, onUp, onCancel: stop, onTap, onHover, onKey },
  };
};
