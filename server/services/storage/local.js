const crypto = require("crypto");
const fs = require("fs/promises");
const path = require("path");

const uploadDir = () => process.env.UPLOAD_DIR || path.join(__dirname, "../../uploads");

// basename() keeps every lookup inside the upload folder.
const resolveKey = (key) => path.join(uploadDir(), path.basename(String(key).replace(/\\/g, "/")));

module.exports = {
  name: "local",
  uploadDir,

  async save(buffer, { extension }) {
    const key = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}.${extension}`;
    await fs.mkdir(uploadDir(), { recursive: true });
    await fs.writeFile(resolveKey(key), buffer);
    return { url: `uploads/${key}`, storageKey: `local:${key}` };
  },

  async remove(key) {
    await fs.rm(resolveKey(key), { force: true });
  },

  /** Read a file from a stored "uploads/..." path, or null if this machine does not have it. */
  async readStoredPath(storedPath) {
    try {
      return await fs.readFile(resolveKey(storedPath));
    } catch {
      return null;
    }
  },
};
