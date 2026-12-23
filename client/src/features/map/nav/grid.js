/** Reads the navigation grid built by the server (server/services/map/navGrid.js). */
export const CELL = { OUTSIDE: 0, WALKABLE: 1, OBSTACLE: 2, RESTRICTED: 3, PLACE: 4, CLEARANCE: 5, GATE: 6 };

export const decodeNav = ({ cells, ...nav }) => {
  const decoded = Uint8Array.from(atob(cells), (char) => char.charCodeAt(0));
  if (decoded.length !== nav.cols * nav.rows) throw new Error("The map's route data is incomplete.");
  return { ...nav, cells: decoded };
};

export const isOpen = (code) => code === CELL.WALKABLE || code === CELL.GATE;

export const cellCenter = ({ cols, cellSize }, cell) => [
  ((cell % cols) + 0.5) * cellSize,
  (Math.floor(cell / cols) + 0.5) * cellSize,
];

export const accessOf = (nav, featureId) => nav.access.find((entry) => entry.featureId === featureId) || null;
