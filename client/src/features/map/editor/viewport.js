/**
 * Pan and zoom for the map canvas.
 * A view is { x, y, scale }: the map point at the canvas's top-left corner,
 * and how many screen pixels one map unit takes.
 */
const FIT_PADDING = 24;
const MAX_ZOOM_IN = 20;
const MIN_ZOOM_OUT = 0.5;

/** Show the whole map, centred, with its proportions unchanged. */
export const fitView = (map, canvas) => {
  const room = {
    width: Math.max(canvas.width - FIT_PADDING * 2, 1),
    height: Math.max(canvas.height - FIT_PADDING * 2, 1),
  };
  const scale = Math.min(room.width / map.width, room.height / map.height);
  return {
    scale,
    x: map.width / 2 - canvas.width / 2 / scale,
    y: map.height / 2 - canvas.height / 2 / scale,
  };
};

/** Keep the centre of the screen over the map, so it cannot be lost off-screen. */
const keepInSight = (view, map, canvas) => {
  const halfWidth = canvas.width / 2 / view.scale;
  const halfHeight = canvas.height / 2 / view.scale;
  const clamp = (value, low, high) => Math.min(Math.max(value, low), high);
  return {
    ...view,
    x: clamp(view.x, -halfWidth, map.width - halfWidth),
    y: clamp(view.y, -halfHeight, map.height - halfHeight),
  };
};

/** Zoom while keeping the map point under `point` (canvas pixels) still. */
export const zoomAt = (view, factor, point, map, canvas) => {
  const fitted = fitView(map, canvas).scale;
  const scale = Math.min(Math.max(view.scale * factor, fitted * MIN_ZOOM_OUT), fitted * MAX_ZOOM_IN);
  return keepInSight(
    {
      scale,
      x: view.x + point.x / view.scale - point.x / scale,
      y: view.y + point.y / view.scale - point.y / scale,
    },
    map,
    canvas
  );
};

/** Move the map by a distance in screen pixels. */
export const panBy = (view, dx, dy, map, canvas) =>
  keepInSight({ ...view, x: view.x - dx / view.scale, y: view.y - dy / view.scale }, map, canvas);

/** Keep the same map point in the centre when the canvas changes size. */
export const resizeView = (view, before, after) => {
  const scale = view.scale * Math.min(after.width / before.width, after.height / before.height);
  return {
    scale,
    x: view.x + before.width / 2 / view.scale - after.width / 2 / scale,
    y: view.y + before.height / 2 / view.scale - after.height / 2 / scale,
  };
};

export const toViewBox = (view, canvas) =>
  `${view.x} ${view.y} ${canvas.width / view.scale} ${canvas.height / view.scale}`;
