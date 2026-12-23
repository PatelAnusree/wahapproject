const { imageSize } = require("image-size");
const HttpError = require("./httpError");

const EXTENSIONS = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/svg+xml": "svg",
};

const PHOTO_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif"];
const LAYOUT_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];

/** Identify an image from its bytes. The browser-supplied type and filename are not trusted. */
const detectMime = (buffer) => {
  if (!buffer || buffer.length < 12) return null;
  const ascii = (start, end) => buffer.toString("latin1", start, end);

  if (buffer.readUInt32BE(0) === 0x89504e47) return "image/png";
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (ascii(0, 4) === "GIF8") return "image/gif";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (ascii(4, 8) === "ftyp" && /avif|avis/.test(ascii(8, 32))) return "image/avif";

  const head = buffer.toString("utf8", 0, 4096).replace(/^\uFEFF/, "").trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>[]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(head)) {
    return "image/svg+xml";
  }
  return null;
};

const UNSAFE_SVG = [
  /<\s*(?:[\w-]+:)?(?:script|foreignObject|iframe|object|embed|handler)\b/i,
  /[\s"'/]on[a-z]+\s*=/i,
  /javascript\s*:/i,
  /<!ENTITY/i,
];

/** Validate an uploaded image. Returns its real type and extension, or throws a 400. */
const inspectImage = (buffer, allowedTypes) => {
  const mimeType = detectMime(buffer);
  if (!mimeType || !allowedTypes.includes(mimeType)) {
    const names = allowedTypes.map((t) => EXTENSIONS[t].toUpperCase()).join(", ");
    throw new HttpError(400, "UNSUPPORTED_IMAGE", `Unsupported image. Use one of: ${names}.`);
  }
  if (mimeType === "image/svg+xml") {
    const text = buffer.toString("utf8");
    if (UNSAFE_SVG.some((pattern) => pattern.test(text))) {
      throw new HttpError(400, "UNSAFE_SVG", "This SVG contains scripts or embedded content. Export a plain SVG or use PNG.");
    }
  }
  return { mimeType, extension: EXTENSIONS[mimeType] };
};

/** Displayed pixel size, allowing for photos stored sideways (EXIF orientation 5-8). */
const readDimensions = (buffer) => {
  let size;
  try {
    size = imageSize(buffer);
  } catch {
    size = null;
  }
  if (!size || !(size.width > 0) || !(size.height > 0)) {
    throw new HttpError(400, "UNREADABLE_IMAGE", "Could not read the image dimensions.");
  }
  const sideways = size.orientation >= 5;
  return {
    width: sideways ? size.height : size.width,
    height: sideways ? size.width : size.height,
  };
};

module.exports = { PHOTO_TYPES, LAYOUT_TYPES, detectMime, inspectImage, readDimensions };
