/**
 * Copies the text reader used by the map editor into public/ocr, so it is served with
 * the site instead of from another company's server. Runs before "npm start" and "npm run build".
 */
const fs = require("fs");
const path = require("path");

const FILES = [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
];
const target = path.join(__dirname, "public/ocr");

fs.mkdirSync(target, { recursive: true });
for (const file of FILES) fs.copyFileSync(path.join(__dirname, "node_modules", file), path.join(target, path.basename(file)));
