import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import EventImage from "./EventImage";
import { formatTypeLabel } from "../constants/eventTypes";
import { shortDate } from "../utils/events";
import "./EventCard.css";

/** `featured` gives the next event more room at the top of the home page. */
function EventCard({ event, featured = false }) {
  return (
    <article className={`event-card ${featured ? "is-featured" : ""}`}>
      <EventImage event={event} paths={featured ? [event.bannerImage, event.eventImage] : undefined} />
      <div>
        <p className="event-card-date">{shortDate(event)}</p>
        <h3><Link to={`/event/${event._id}`}>{event.name}</Link></h3>
        <p className="event-card-place">{formatTypeLabel(event.type)}, {event.city}</p>
        {featured && event.aboutEvent && <p className="event-card-about">{event.aboutEvent}</p>}
      </div>
    </article>
  );
}

/** Few events get wide cards that fill the row; many get a poster wall. */
export const EventGrid = ({ events }) => (
  <div className={`event-grid ${events.length < 4 ? "is-few" : ""}`}>{events.map((event) => <EventCard key={event._id} event={event} />)}</div>
);

const SLOW = 4000;

export function EventCardsLoading() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div role="status">
      <p className={slow ? "event-slow" : "visually-hidden"}>{slow ? "Still loading. The first visit after a quiet spell can take up to a minute." : "Loading events…"}</p>
      <div className="event-grid is-few">
        {[1, 2, 3].map((key) => <div key={key}><div className="event-image event-loading" /><div className="event-loading is-line" /><div className="event-loading is-line is-short" /></div>)}
      </div>
    </div>
  );
}

export default EventCard;
