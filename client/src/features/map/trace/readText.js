/** Reads the names written on a plan, in the browser. Nothing is sent to another company. */
const HOME = `${process.env.PUBLIC_URL || ""}/ocr`;
const MAX_BOXES = 90;
const ONE_BLOCK = "6";
const SCATTERED = "11";

const wordsOf = ({ data }) =>
  (data.blocks || []).flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines.flatMap((line) => line.words)));

const newCanvas = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = "high";
  return [canvas, context];
};

/**
 * `picture` is the full-size image, `plan` the segmented smaller copy. Returns words placed in
 * the plan's pixels: [{ text, confidence, x, y, w, h }].
 */
export const readText = async (picture, plan, onProgress = () => {}) => {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, { workerPath: `${HOME}/worker.min.js`, corePath: HOME, langPath: HOME, gzip: true, workerBlobURL: false });
  const k = picture.naturalWidth / plan.width;
  const words = [];
  try {
    // Each box by itself, enlarged and turned level: far more reliable than the whole plan at once.
    await worker.setParameters({ tessedit_pageseg_mode: ONE_BLOCK });
    const boxes = plan.boxes.filter((box) => Math.min(box.w, box.h) >= 18).slice(0, MAX_BOXES);
    for (const [i, box] of boxes.entries()) {
      onProgress(i / (boxes.length + 1));
      const inset = 2.5; // Leaves the box's own outline out.
      const [w, h] = [(box.w - inset * 2) * k, (box.h - inset * 2) * k];
      const zoom = Math.min(4, Math.max(1, 150 / h));
      const pad = 16;
      const [canvas, context] = newCanvas(w * zoom + pad * 2, h * zoom + pad * 2);
      context.save();
      context.beginPath();
      context.rect(pad, pad, w * zoom, h * zoom);
      context.clip();
      context.translate(canvas.width / 2, canvas.height / 2);
      context.scale(zoom, zoom);
      context.rotate((-box.rotation * Math.PI) / 180);
      context.drawImage(picture, -box.x * k, -box.y * k);
      context.restore();
      const read = await worker.recognize(canvas, {}, { blocks: true });
      const scale = 1 / (zoom * k);
      for (const { text, confidence, bbox } of wordsOf(read)) {
        // Positions only need the right order inside the box, so its turn is ignored.
        words.push({
          text, confidence,
          x: box.x + ((bbox.x0 + bbox.x1) / 2 - canvas.width / 2) * scale * 0.9,
          y: box.y + ((bbox.y0 + bbox.y1) / 2 - canvas.height / 2) * scale * 0.9,
          w: (bbox.x1 - bbox.x0) * scale, h: (bbox.y1 - bbox.y0) * scale,
        });
      }
    }

    // Then whatever is written between the boxes.
    onProgress(boxes.length / (boxes.length + 1));
    const zoom = Math.min(2, 2200 / Math.max(picture.naturalWidth, picture.naturalHeight));
    const [canvas, context] = newCanvas(picture.naturalWidth * zoom, picture.naturalHeight * zoom);
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    await worker.setParameters({ tessedit_pageseg_mode: SCATTERED });
    const scale = 1 / (zoom * k);
    for (const { text, confidence, bbox } of wordsOf(await worker.recognize(canvas, {}, { blocks: true }))) {
      const [x, y] = [((bbox.x0 + bbox.x1) / 2) * scale, ((bbox.y0 + bbox.y1) / 2) * scale];
      if (plan.boxes.some((box) => x > box.left && x < box.right && y > box.top && y < box.bottom)) continue;
      words.push({ text, confidence, x, y, w: (bbox.x1 - bbox.x0) * scale, h: (bbox.y1 - bbox.y0) * scale });
    }
    return words;
  } finally {
    worker.terminate();
  }
};
