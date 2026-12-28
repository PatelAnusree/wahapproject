/** Turns text read from a plan into names and types for its places. */
const TYPES = [
  ["exit", /\b(exit|way ?out)\b/],
  ["entry", /\b(entry|entrance|entrace|gate|way ?in|welcome)\b/],
  ["restroom", /\b(toilets?|rest ?rooms?|wash ?rooms?|wc|urinals?|bath ?rooms?)\b/],
  ["stage", /\b(stage|auditorium|amphitheat(re|er)|music|theat(re|er)|arena|concert)\b/],
  ["help", /\b(help|info|information|first ?aid|medical|registration|reception|security|tickets?|enquiry|desk)\b/],
  ["game", /\b(games?|rides?|play|kids|wheel|carousel|fun|bouncy|zone)\b/],
  ["food", /\b(food|caf(e|é|eteria)|coffee|chai|tea|kitchen|biryani|dosa|tiffins?|juice|snacks?|ice ?cream|bakery|bar|restaurant|dining|sweets?|pizza|burger|canteen|drinks?)\b/],
  ["other", /\b(parking|office|storage|store ?room|generator|vip|backstage|garden|lounge)\b/],
];

export const typeOfName = (name) => TYPES.find(([, pattern]) => pattern.test(name.toLowerCase()))?.[0] || "stall";
export const isWaterName = (name) => /\b(pond|lake|pool|river|fountain|water ?body)\b/i.test(name);

const tidyWord = (word) => {
  if (word === "Al" || word === "Als") return word.replace("l", "I"); // A capital I reads as a small l.
  if (word !== word.toUpperCase() || /\d/.test(word) || word.length < 3 || (word.length === 3 && !/[AEIOUY]/.test(word))) return word;
  return word[0] + word.slice(1).toLowerCase();
};
export const tidyName = (text) =>
  text.replace(/[^\p{L}\p{N}&+'’./\- ]/gu, " ").replace(/\s+/g, " ").replace(/^[-./' ]+|[-./' ]+$/g, "").split(" ").map(tidyWord).join(" ").slice(0, 80);

const isReadable = ({ text, confidence }) => confidence >= 55 && /[\p{L}\p{N}]/u.test(text);

/** Words in reading order: line by line, left to right. */
export const joinWords = (words) => {
  const lines = [];
  for (const word of [...words].sort((a, b) => a.y - b.y)) {
    const line = lines.find((l) => Math.abs(l.y - word.y) < Math.max(l.h, word.h) * 0.6);
    if (line) line.words.push(word);
    else lines.push({ y: word.y, h: word.h, words: [word] });
  }
  return lines.map((line) => line.words.sort((a, b) => a.x - b.x).map(({ text }) => text).join(" ")).join(" ");
};

/** Words standing close together, such as a two-line label. */
export const groupWords = (words) => {
  const groups = [];
  for (const word of words.filter((w) => isReadable(w) && w.text.replace(/[^\p{L}\p{N}]/gu, "").length > 1)) {
    const near = groups.filter((group) =>
      group.some((other) => {
        const height = Math.max(other.h, word.h);
        const gapX = Math.abs(other.x - word.x) - (other.w + word.w) / 2;
        const gapY = Math.abs(other.y - word.y) - (other.h + word.h) / 2;
        return gapX < height * 0.9 && gapY < height * 0.7 && Math.min(other.h, word.h) > height * 0.5;
      })
    );
    const merged = [word, ...near.flat()];
    near.forEach((group) => groups.splice(groups.indexOf(group), 1));
    groups.push(merged);
  }
  return groups.map((group) => {
    const left = Math.min(...group.map((w) => w.x - w.w / 2));
    const right = Math.max(...group.map((w) => w.x + w.w / 2));
    const top = Math.min(...group.map((w) => w.y - w.h / 2));
    const bottom = Math.max(...group.map((w) => w.y + w.h / 2));
    return { name: tidyName(joinWords(group)), x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top };
  }).filter(({ name }) => name.replace(/[^\p{L}]/gu, "").length > 1);
};

export const nameFrom = (words) => {
  const name = tidyName(joinWords(words.filter(isReadable)));
  return name.replace(/[^\p{L}\p{N}]/gu, "").length > 1 ? name : "";
};
