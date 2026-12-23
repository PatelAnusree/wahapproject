import { useCallback, useEffect, useRef, useState } from "react";
import { fitView, panBy, toViewBox, zoomAt } from "./viewport";

const BUTTON_ZOOM = 1.4;
const KEY_PAN = 60;

/** Zoomable, pannable drawing surface in map units. The floor plan is a tracing layer. */
function MapCanvas({ width, height, imageUrl, imageOpacity, onImageError }) {
  const frameRef = useRef(null);
  const pointers = useRef(new Map());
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

  useEffect(fit, [fit]);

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

  const handlePointerDown = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, pointOf(e));
  };

  const handlePointerMove = (e) => {
    const previous = pointers.current.get(e.pointerId);
    if (!previous) return;
    const next = pointOf(e);
    const others = [...pointers.current.entries()].filter(([id]) => id !== e.pointerId);
    pointers.current.set(e.pointerId, next);

    if (others.length === 0) {
      pan(next.x - previous.x, next.y - previous.y);
    } else if (others.length === 1) {
      // Pinch: each finger moves the midpoint by half and changes the spread.
      const anchor = others[0][1];
      const spread = (p) => Math.hypot(p.x - anchor.x, p.y - anchor.y) || 1;
      pan((next.x - previous.x) / 2, (next.y - previous.y) / 2);
      zoom(spread(next) / spread(previous), { x: (next.x + anchor.x) / 2, y: (next.y + anchor.y) / 2 });
    }
  };

  const handlePointerEnd = (e) => pointers.current.delete(e.pointerId);

  const handleKeyDown = (e) => {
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
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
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
