import { useEffect, useState } from "react";
import { EVENT_TYPES, formatTypeLabel, normalizeType } from "../constants/eventTypes";
import { imageUrl } from "../utils/events";
import "./EventCard.css";

const TONES = ["peacock", "marigold", "rani"];
const ROUTES = [
  { path: "M-10 60 H70 V130 H150 V210 H210", end: [70, 60] },
  { path: "M160 -10 V70 H50 V150 H210", end: [50, 150] },
  { path: "M-10 170 H60 V50 H130 V110 H210", end: [130, 50] },
  { path: "M40 -10 V110 H150 V50 H210", end: [150, 110] },
];
/** The same type always gets the same poster, and neighbouring types differ. */
const designOf = (type) => {
  const known = EVENT_TYPES.findIndex(({ value }) => value === normalizeType(type));
  const n = known >= 0 ? known : EVENT_TYPES.length + (type || "").length;
  return { tone: TONES[n % TONES.length], route: ROUTES[n % ROUTES.length] };
};

/** An event's picture. Without one, or if it fails to load, a poster made from the event's type. */
function EventImage({ event, paths, alt = "", className = "" }) {
  const src = (paths || [event.eventImage, event.bannerImage]).map(imageUrl).find(Boolean) || "";
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);

  if (src && !failed) return <img className={`event-image ${className}`} src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} />;
  const { tone, route } = designOf(event.type);
  return (
    <span className={`event-image event-poster is-${tone} ${className}`} aria-hidden="true">
      <svg viewBox="0 0 200 250" preserveAspectRatio="xMidYMid slice">
        <path d={route.path} fill="none" stroke="currentColor" strokeWidth="14" strokeLinejoin="round" opacity="0.28" />
        <circle cx={route.end[0]} cy={route.end[1]} r="13" fill="currentColor" opacity="0.5" />
      </svg>
      <span>{formatTypeLabel(event.type)}</span>
    </span>
  );
}

export default EventImage;
