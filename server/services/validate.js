/** Form fields can arrive as arrays or objects; only plain text is accepted. */
const toText = (value) => (typeof value === "string" ? value : typeof value === "number" ? String(value) : undefined);

const isHttpUrl = (value) => {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

module.exports = { toText, isHttpUrl, escapeRegex };
