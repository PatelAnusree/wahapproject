/**
 * The only place that converts map units (y down) to Leaflet positions (latitude up).
 *   latitude = map height - y, longitude = x
 */
export const toLatLngBounds = ({ left, top, right, bottom }, { height }) => [
  [height - bottom, left],
  [height - top, right],
];
