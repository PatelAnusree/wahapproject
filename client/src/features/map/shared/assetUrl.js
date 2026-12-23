import API_URL from "../../../config";

/** Absolute URL for a stored image path. Older paths may contain Windows backslashes. */
export const assetUrl = (path) => {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_URL}/${path.replace(/\\/g, "/").split("/").map(encodeURIComponent).join("/")}`;
};
