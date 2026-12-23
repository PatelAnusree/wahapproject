const HttpError = require("../httpError");

const LONG_SIDE = 1000;
const MAX_RATIO = 10;

/** Map size in map units: the longer side is always 1000 and proportions are kept. */
const toMapSize = (width, height) => {
  const w = Number(width);
  const h = Number(height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    throw new HttpError(400, "INVALID_SIZE", "Width and height must be positive numbers.");
  }
  if (Math.max(w, h) / Math.min(w, h) > MAX_RATIO) {
    throw new HttpError(400, "INVALID_SIZE", `The plan is too narrow. One side can be at most ${MAX_RATIO} times the other.`);
  }
  const scale = LONG_SIDE / Math.max(w, h);
  const round = (n) => Math.round(n * scale * 1000) / 1000;
  return { width: round(w), height: round(h) };
};

module.exports = { LONG_SIDE, toMapSize };
