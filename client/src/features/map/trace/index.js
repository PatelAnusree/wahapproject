/** Builds a map from an uploaded floor plan: finds walkways, places and obstacles, and reads their names. */
import { newId } from "../editor/features";
import { buildFeatures } from "./buildFeatures";
import { readText } from "./readText";
import { segmentPlan } from "./segment";

const LONG_SIDE = 640; // pixels: enough to find paths and stalls, and quick on a phone

/** A problem worth showing to the organizer as it is. */
class PlanError extends Error {
  isPlanError = true;
}

const loadPicture = async (url) => {
  let blob;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error();
    blob = await response.blob();
  } catch {
    throw new PlanError("The picture could not be opened. If you used a link, upload the file instead.");
  }
  const address = URL.createObjectURL(blob);
  const picture = new Image();
  try {
    await new Promise((resolve, reject) => {
      picture.onload = resolve;
      picture.onerror = reject;
      picture.src = address;
    });
  } catch {
    URL.revokeObjectURL(address);
    throw new PlanError("The picture could not be opened. Try a PNG or JPG file.");
  }
  return { picture, release: () => URL.revokeObjectURL(address) };
};

const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 30));

/** `walkwayAt` is an optional [x, y] in map units, pointed out by the organizer. */
export const traceImage = async (url, map, { walkwayAt, onProgress = () => {} } = {}) => {
  onProgress("Opening the picture…");
  const { picture, release } = await loadPicture(url);
  try {
    const scale = LONG_SIDE / Math.max(picture.naturalWidth, picture.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(picture.naturalWidth * scale);
    canvas.height = Math.round(picture.naturalHeight * scale);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);

    onProgress("Finding walkways, stalls and obstacles…");
    await nextFrame(); // Lets the message appear before the work starts.
    const toPlan = (point) => [
      Math.min(canvas.width - 1, Math.max(0, (point[0] / map.width) * canvas.width)),
      Math.min(canvas.height - 1, Math.max(0, (point[1] / map.height) * canvas.height)),
    ];
    const plan = segmentPlan(context.getImageData(0, 0, canvas.width, canvas.height), { walkwayAt: walkwayAt && toPlan(walkwayAt) });
    if (!plan.walkways.length) throw new PlanError("No walkway was found. Choose “Point at a walkway” and click one on the plan.");

    let words = [];
    const notes = [];
    try {
      words = await readText(picture, plan, (done) => onProgress(`Reading names… ${Math.round(done * 100)}%`));
    } catch (error) {
      console.error("Reading the plan's text failed:", error);
      notes.push("The names could not be read, so places are numbered. Select each one to name it.");
    }
    onProgress("Drawing the map…");
    await nextFrame();
    const built = buildFeatures(plan, words, map, newId);
    return { ...built, notes: notes.length ? notes : built.notes };
  } finally {
    release();
  }
};
