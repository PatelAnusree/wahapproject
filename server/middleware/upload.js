const multer = require("multer");

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

// Kept in memory so the content can be checked before anything is stored.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 3 },
});

module.exports = upload;
