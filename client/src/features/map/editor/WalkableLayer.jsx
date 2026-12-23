import { useMemo } from "react";
import { CELL } from "../nav/grid";

const COLORS = {
  [CELL.WALKABLE]: [34, 197, 94, 120],
  [CELL.GATE]: [21, 128, 61, 170],
  [CELL.CLEARANCE]: [250, 204, 21, 150],
  [CELL.OBSTACLE]: [220, 38, 38, 140],
  [CELL.RESTRICTED]: [220, 38, 38, 140],
};

/** Shows how route finding sees the map: green can be walked, yellow is too close to something. */
function WalkableLayer({ nav }) {
  const url = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = nav.cols;
    canvas.height = nav.rows;
    const context = canvas.getContext("2d");
    if (!context) return "";
    const image = context.createImageData(nav.cols, nav.rows);
    nav.cells.forEach((code, i) => {
      if (COLORS[code]) image.data.set(COLORS[code], i * 4);
    });
    context.putImageData(image, 0, 0);
    return canvas.toDataURL();
  }, [nav]);
  if (!url) return null;
  return (
    <image
      href={url}
      width={nav.cols * nav.cellSize}
      height={nav.rows * nav.cellSize}
      preserveAspectRatio="none"
      pointerEvents="none"
      style={{ imageRendering: "pixelated" }}
    />
  );
}

export default WalkableLayer;
