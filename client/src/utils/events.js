import API_URL from "../config";

const parse = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};
const show = (date, options) => date.toLocaleDateString("en-IN", options);

/** Short date for cards: "Sat, 11 Apr", "10–11 Apr" or "30 Apr – 2 May". */
export const shortDate = ({ date, endDate } = {}) => {
  const [from, to] = [parse(date), parse(endDate)];
  if (!from) return "Date to be announced";
  if (!to || to.getTime() === from.getTime()) return show(from, { weekday: "short", day: "numeric", month: "short" });
  if (from.getMonth() === to.getMonth() && from.getFullYear() === to.getFullYear()) {
    return `${from.getDate()}–${to.getDate()} ${show(from, { month: "short" })}`;
  }
  return `${show(from, { day: "numeric", month: "short" })} – ${show(to, { day: "numeric", month: "short" })}`;
};

/** Full date with the year, for the event page and dashboards. */
export const longDate = ({ date, endDate } = {}) => {
  const [from, to] = [parse(date), parse(endDate)];
  const options = { day: "numeric", month: "short", year: "numeric" };
  if (!from) return "Date to be announced";
  return !to || to.getTime() === from.getTime() ? show(from, options) : `${show(from, options)} – ${show(to, options)}`;
};

export const isPast = ({ date, endDate } = {}) => {
  const last = parse(endDate || date);
  if (!last) return false;
  last.setHours(23, 59, 59, 999);
  return last < new Date();
};

/** Organizers type "18", "18+" or "All Ages". */
export const ageLabel = (value) => {
  const text = String(value || "").trim();
  if (!text) return "All ages";
  return /^\d+$/.test(text) ? `${text}+` : text;
};

/** Address of a stored image, or "" when the event has none of its own. */
export const imageUrl = (path) => {
  if (!path || path.includes("placeholder_")) return "";
  return path.startsWith("http") ? path : `${API_URL}/${path.replace(/\\/g, "/")}`;
};

export const byDate = (a, b) => (parse(a.date)?.getTime() || 0) - (parse(b.date)?.getTime() || 0) || (a.name || "").localeCompare(b.name || "");
