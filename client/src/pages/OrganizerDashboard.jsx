import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { FaEdit, FaMapMarkedAlt, FaPlus, FaTrash } from "react-icons/fa";
import API_URL from "../config";
import EventImage from "../components/EventImage";
import { authHeaders } from "../context/AuthContext";
import { formatTypeLabel } from "../constants/eventTypes";
import { isPast, longDate } from "../utils/events";
import "./AdminDashboard.css";

const STATUS_LABELS = { approved: "Public", pending: "Waiting for review", rejected: "Not approved" };

function OrganizerDashboard() {
  const [events, setEvents] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const { data } = await axios.get(`${API_URL}/api/events/my/events`, { headers: authHeaders() });
      setEvents(data);
      setStatus("ready");
    } catch (err) {
      console.error("Failed to load my events:", err);
      setStatus("error");
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const remove = async (event) => {
    if (!window.confirm(`Delete “${event.name}” with its map and comments? This cannot be undone.`)) return;
    setError("");
    try {
      await axios.delete(`${API_URL}/api/events/${event._id}`, { headers: authHeaders() });
      setEvents((list) => list.filter(({ _id }) => _id !== event._id));
    } catch (err) {
      console.error("Failed to delete the event:", err);
      setError(`“${event.name}” could not be deleted. Please try again.`);
    }
  };

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>My events</h1>
          <p>Edit your events and draw the maps your visitors follow.</p>
        </div>
        <Link className="btn is-primary" to="/organizer/create"><FaPlus aria-hidden="true" /> Create event</Link>
      </div>

      {error && <p className="notice is-error" role="alert">{error}</p>}
      {status === "loading" && <p className="loading" role="status">Loading your events…</p>}
      {status === "error" && (
        <div className="empty" role="alert">
          <h2>Your events could not be loaded</h2>
          <p>Check your connection, then try again.</p>
          <button type="button" className="btn is-primary" onClick={load}>Try again</button>
        </div>
      )}
      {status === "ready" && !events.length && (
        <div className="empty">
          <h2>Create your first event</h2>
          <p>Add the details, then draw the venue map. An admin reviews it before it is public.</p>
          <Link className="btn is-primary" to="/organizer/create">Create event</Link>
        </div>
      )}
      {status === "ready" && events.length > 0 && (
        <div className="ad-events">
          {events.map((event) => (
            <article key={event._id} className="ad-event">
              <EventImage event={event} />
              <div className="ad-event-body">
                <h3><Link to={`/event/${event._id}`}>{event.name}</Link></h3>
                <p>{longDate(event)}</p>
                <p>{formatTypeLabel(event.type)}, {event.city}</p>
                {event.status === "rejected" && event.statusNote && <p className="ad-note">Reason: {event.statusNote}</p>}
              </div>
              <div className="ad-badges">
                <span className={`badge is-${event.status}`}>{STATUS_LABELS[event.status] || STATUS_LABELS.pending}</span>
                {isPast(event) && <span className="badge">Past</span>}
              </div>
              <div className="ad-actions">
                <Link className="btn is-small" to={`/organizer/map/${event._id}`}><FaMapMarkedAlt aria-hidden="true" /> Map</Link>
                <Link className="btn is-small" to={`/organizer/edit/${event._id}`}><FaEdit aria-hidden="true" /> Edit</Link>
                <button type="button" className="btn is-small is-danger" aria-label={`Delete ${event.name}`} title="Delete" onClick={() => remove(event)}><FaTrash aria-hidden="true" /></button>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}

export default OrganizerDashboard;
