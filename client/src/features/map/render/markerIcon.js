import L from "leaflet";
import { escapeHtml } from "../shared/escapeHtml";
import { placeStyle } from "./theme";

/** Marker for the older grid map, drawn the same way for visitors and in its editor. */
export const markerIcon = ({ type, name = "", visited, active, onPath }) => {
  const { icon, fill, stroke } = placeStyle(type);
  return L.divIcon({
    className: "",
    html: `
      <div class="vm-marker ${active ? "is-active" : ""} ${onPath ? "is-on-path" : ""}">
        <span class="vm-marker-tile" style="background:${fill};border-color:${stroke}">${icon}</span>
        ${name ? `<span class="vm-marker-name">${escapeHtml(name)}${visited ? "<b> ✔</b>" : ""}</span>` : ""}
      </div>`,
    iconSize: [96, 72],
    iconAnchor: [48, 24],
    popupAnchor: [0, -26],
  });
};
