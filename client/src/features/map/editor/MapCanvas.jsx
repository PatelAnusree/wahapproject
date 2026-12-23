import { useCallback, useEffect, useRef, useState } from "react";
import { fitView, panBy, resizeView, toViewBox, zoomAt } from "./viewport";

const BUTTON_ZOOM = 1.4;
const KEY_PAN = 60;
const DRAG_THRESHOLD = 4; // pixels

/**
 * Zoomable, pannable drawing surface in map units. The floor plan is a tracing layer.
 *
 * `children` is called with the current scale and draws inside the map.
 * `tools` receives pointer events in map units:
 *   onDown(point, target) - return true to take over the drag; otherwise it pans the map
 *   onMove(point, moved), onUp(point, moved), onCancel() - only for drags it took over
 *   onTap(point, target, scale) - a press without movement that was not taken over
 *   onHover(point) - pointer moving without a button pressed
 *   onKey(event) - return true if handled
 */
function MapCanvas({ width, height, imageUrl, imageOpacity, onImageError, tools = {}, cursor, children }) {
  const frameRef = useRef(null);
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const [canvas, setCanvas] = useState(null);
  const [view, setView] = useState(null);

  useEffect(() => {
    const frame = frameRef.current;
    const measure = () => {
      if (frame.clientWidth && frame.clientHeight) {
        setCanvas({ width: frame.clientWidth, height: frame.clientHeight });
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  const fit = useCallback(() => {
    if (canvas) setView(fitView({ width, height }, canvas));
  }, [canvas, width, height]);

  // Fit when the map itself changes. When only the window does, keep the user's place and zoom.
  const shown = useRef(null);
  useEffect(() => {
    if (!canvas) return;
    const last = shown.current;
    shown.current = { width, height, canvas };
    if (!last || last.width !== width || last.height !== height) fit();
    else setView((current) => current && resizeView(current, last.canvas, canvas));
  }, [canvas, width, height, fit]);

  const zoom = useCallback(
    (factor, point) => {
      if (!canvas) return;
      const target = point || { x: canvas.width / 2, y: canvas.height / 2 };
      setView((current) => current && zoomAt(current, factor, target, { width, height }, canvas));
    },
    [canvas, width, height]
  );

  const pan = useCallback(
    (dx, dy) => {
      if (canvas) setView((current) => current && panBy(current, dx, dy, { width, height }, canvas));
    },
    [canvas, width, height]
  );

  // React registers wheel listeners as passive, which would let the page scroll too.
  useEffect(() => {
    const frame = frameRef.current;
    const onWheel = (e) => {
      e.preventDefault();
      const box = frame.getBoundingClientRect();
      const pixels = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoom(Math.exp(-pixels * 0.0015), { x: e.clientX - box.left, y: e.clientY - box.top });
    };
    frame.addEventListener("wheel", onWheel, { passive: false });
    return () => frame.removeEventListener("wheel", onWheel);
  }, [zoom]);

  const pointOf = (e) => {
    const box = frameRef.current.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };

  const toMap = ({ x, y }) => [view.x + x / view.scale, view.y + y / view.scale];

  const handlePointerDown = (e) => {
    if (!view) return;
    const { target } = e;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const point = pointOf(e);
    pointers.current.set(e.pointerId, point);

    if (pointers.current.size > 1) {
      if (gesture.current?.claimed) tools.onCancel?.();
      gesture.current = { moved: true };
      return;
    }
    const main = e.button === 0;
    gesture.current = { start: point, target, main, moved: false };
    gesture.current.claimed = main && Boolean(tools.onDown?.(toMap(point), target));
  };

  const handlePointerMove = (e) => {
    if (!view) return;
    const previous = pointers.current.get(e.pointerId);
    const next = pointOf(e);
    if (!previous) {
      tools.onHover?.(toMap(next));
      return;
    }
    const others = [...pointers.current.entries()].filter(([id]) => id !== e.pointerId);
    pointers.current.set(e.pointerId, next);

    if (others.length === 1) {
      // Pinch: each finger moves the midpoint by half and changes the spread.
      const anchor = others[0][1];
      const spread = (p) => Math.hypot(p.x - anchor.x, p.y - anchor.y) || 1;
      pan((next.x - previous.x) / 2, (next.y - previous.y) / 2);
      zoom(spread(next) / spread(previous), { x: (next.x + anchor.x) / 2, y: (next.y + anchor.y) / 2 });
      return;
    }
    const current = gesture.current;
    if (others.length || !current) return;

    let from = previous;
    if (!current.moved) {
      if (Math.hypot(next.x - current.start.x, next.y - current.start.y) < DRAG_THRESHOLD) return;
      current.moved = true;
      from = current.start;
    }
    if (current.claimed) tools.onMove?.(toMap(next), true);
    else pan(next.x - from.x, next.y - from.y);
  };

  const handlePointerUp = (e) => {
    if (!pointers.current.delete(e.pointerId)) return;
    const current = gesture.current;
    if (pointers.current.size) return; // One finger of a pinch is still down: it keeps panning.
    gesture.current = null;
    if (!current || !view) return;
    const point = toMap(pointOf(e));
    if (current.claimed) tools.onUp?.(point, current.moved);
    else if (!current.moved && current.main) tools.onTap?.(point, current.target, view.scale);
  };

  const handlePointerCancel = (e) => {
    pointers.current.delete(e.pointerId);
    if (gesture.current?.claimed) tools.onCancel?.();
    gesture.current = null;
  };

  const handleKeyDown = (e) => {
    if (tools.onKey?.(e)) return;
    const actions = {
      ArrowLeft: () => pan(KEY_PAN, 0),
      ArrowRight: () => pan(-KEY_PAN, 0),
      ArrowUp: () => pan(0, KEY_PAN),
      ArrowDown: () => pan(0, -KEY_PAN),
      "+": () => zoom(BUTTON_ZOOM),
      "=": () => zoom(BUTTON_ZOOM),
      "-": () => zoom(1 / BUTTON_ZOOM),
      0: fit,
    };
    if (e.ctrlKey || e.metaKey || !actions[e.key]) return;
    e.preventDefault();
    actions[e.key]();
  };

  return (
    <div className="mc-shell">
      <div
        ref={frameRef}
        className="mc-frame"
        role="application"
        aria-label="Floor plan. Drag or use arrow keys to move, plus and minus to zoom, 0 to fit."
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        style={cursor ? { cursor } : undefined}
      >
        {view && canvas && (
          <svg width="100%" height="100%" viewBox={toViewBox(view, canvas)}>
            <rect className="mc-sheet" x={0} y={0} width={width} height={height} />
            {imageUrl && (
              <image
                href={imageUrl}
                x={0}
                y={0}
                width={width}
                height={height}
                opacity={imageOpacity}
                preserveAspectRatio="xMidYMid meet"
                onError={onImageError}
              />
            )}
            {children?.(view.scale)}
            <rect className="mc-border" x={0} y={0} width={width} height={height} />
          </svg>
        )}
      </div>
      <div className="mc-zoom">
        <button type="button" onClick={() => zoom(BUTTON_ZOOM)} aria-label="Zoom in">+</button>
        <button type="button" onClick={() => zoom(1 / BUTTON_ZOOM)} aria-label="Zoom out">−</button>
        <button type="button" onClick={fit}>Fit</button>
      </div>
    </div>
  );
}

export default MapCanvas;
