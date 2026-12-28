/** One source for map names, icons and colours, used by the editor and the finished map. */
export const PLACE_STYLES = {
  stall: { label: "Stall", icon: "🛍️", fill: "#fde8e4", stroke: "#c2410c" },
  stage: { label: "Stage", icon: "🎤", fill: "#fef3c7", stroke: "#b45309" },
  restroom: { label: "Restroom", icon: "🚻", fill: "#ccfbf1", stroke: "#0f766e" },
  food: { label: "Food court", icon: "🍔", fill: "#ffedd5", stroke: "#c2570c" },
  help: { label: "Help desk", icon: "🧭", fill: "#e0e7ff", stroke: "#4338ca" },
  entry: { label: "Entry", icon: "🚪", fill: "#dcfce7", stroke: "#15803d" },
  exit: { label: "Exit", icon: "🏁", fill: "#e2e8f0", stroke: "#475569" },
  game: { label: "Game", icon: "🎯", fill: "#fae8ff", stroke: "#a21caf" },
  other: { label: "Other", icon: "📍", fill: "#f1f5f9", stroke: "#475569" },
};

export const KIND_LABELS = {
  place: "Place",
  corridor: "Walkway",
  ground: "Grass or water",
  wall: "Wall",
  obstacle: "Obstacle",
  restricted: "Restricted area",
};

export const placeStyle = (type) => PLACE_STYLES[type] || PLACE_STYLES.other;

/** People walk through gates, so they are not solid and need no entrance side. */
export const isGate = (placeType) => placeType === "entry" || placeType === "exit";

export const featureName = (feature) =>
  feature.kind === "place"
    ? feature.label.trim() || `Unnamed ${placeStyle(feature.placeType).label.toLowerCase()}`
    : KIND_LABELS[feature.kind];
