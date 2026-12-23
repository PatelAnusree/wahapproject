const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Leaflet's divIcon takes an HTML string, so user text must be escaped by hand. */
export const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ENTITIES[char]);
