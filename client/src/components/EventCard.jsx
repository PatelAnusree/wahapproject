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

export const EventCardsLoading = () => (
  <div className="event-grid" role="status">
    <span className="visually-hidden">Loading events…</span>
    {[1, 2, 3, 4].map((key) => <div key={key} className="event-image event-loading" />)}
  </div>
);

export default EventCard;
