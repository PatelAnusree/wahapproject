import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { FaArrowLeft, FaExpand, FaMapMarkedAlt, FaQrcode } from "react-icons/fa";
import { QRCodeCanvas } from "qrcode.react";
import EventImage from "../components/EventImage";
import VenueMap from "../components/VenueMap";
import { authHeaders, useAuth } from "../context/AuthContext";
import { formatTypeLabel } from "../constants/eventTypes";
import { ageLabel, longDate } from "../utils/events";
import API_URL from "../config";
import "./Eventdetails.css";

function EventDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isLoggedIn } = useAuth();
  const [event, setEvent] = useState(null);
  const [status, setStatus] = useState("loading");
  const [showQR, setShowQR] = useState(false);

  useEffect(() => {
    let current = true;
    setStatus("loading");
    axios.get(`${API_URL}/api/events/${id}`, { headers: authHeaders() }).then(
      ({ data }) => {
        if (!current) return;
        setEvent(data);
        setStatus("ready");
      },
      (err) => {
        if (!current) return;
        console.error("Failed to load the event:", err);
        setStatus([400, 404].includes(err.response?.status) ? "missing" : "error");
      }
    );
    return () => {
      current = false;
    };
  }, [id]);

  if (status === "loading") return <main className="loading" role="status">Loading event…</main>;
  if (status !== "ready") {
    return (
      <main className="page">
        <div className="empty" role="alert">
          <h1>{status === "missing" ? "This event was not found" : "The event could not be loaded"}</h1>
          <p>{status === "missing" ? "It may have ended or been removed." : "Check your connection, then open this page again."}</p>
          <Link className="btn is-primary" to="/events">See all events</Link>
        </div>
      </main>
    );
  }

  // Sign-in brings people back here afterwards.
  const comeBack = () => sessionStorage.setItem("pendingMapRedirect", id);
  const facts = [
    ["Type", formatTypeLabel(event.type)],
    ["Entry", event.ticketType],
    ["Duration", event.duration],
    ["Ages", ageLabel(event.ageLimit)],
    ["Language", event.language],
  ].filter(([, value]) => value);

  return (
    <main className="page event-page">
      <button type="button" className="back-link" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/events"))}>
        <FaArrowLeft aria-hidden="true" /> Back
      </button>

      <div className="event-top">
        <div>
          <p className="event-date">{longDate(event)}</p>
          <h1>{event.name}</h1>
          <p className="event-place">{[event.address, event.city].filter(Boolean).join(", ")}</p>
          <div className="row">
            <a className="btn is-primary" href="#venue-map"><FaMapMarkedAlt aria-hidden="true" /> See the venue map</a>
            <button type="button" className="btn" aria-expanded={showQR} onClick={() => setShowQR(!showQR)}><FaQrcode aria-hidden="true" /> {showQR ? "Hide QR code" : "Show QR code"}</button>
          </div>
          {showQR && (
            <div className="event-qr">
              {isLoggedIn ? (
                <>
                  <QRCodeCanvas value={id} size={148} level="H" marginSize={2} />
                  <p>Scan this with “Scan QR” in WAHAP to open this event and its map on another phone.</p>
                </>
              ) : (
                <p><Link to="/signin" onClick={comeBack}>Sign in</Link> to see this event’s QR code.</p>
              )}
            </div>
          )}
        </div>
        <EventImage event={event} paths={[event.bannerImage, event.eventImage]} alt={event.name} />
      </div>

      <dl className="event-facts">
        {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>

      <section className="event-about">
        <h2>About this event</h2>
        <p>{event.aboutEvent || "The organizer has not added a description yet."}</p>
      </section>

      <section id="venue-map">
        <div className="page-head">
          <div>
            <h2>Venue map</h2>
            <p>Pick any place to see what it is, read comments and get walking directions.</p>
          </div>
          {isLoggedIn && <Link className="btn is-small" to={`/event/${id}/map`}><FaExpand aria-hidden="true" /> Full screen</Link>}
        </div>
        {isLoggedIn ? (
          <div className="event-map"><VenueMap eventId={id} /></div>
        ) : (
          <div className="empty">
            <h3>Sign in to use the map</h3>
            <p>It is free, and it lets you leave comments for other visitors.</p>
            <div className="row">
              <Link className="btn is-primary" to="/signin" onClick={comeBack}>Sign in</Link>
              <Link className="btn" to="/signup" onClick={comeBack}>Create an account</Link>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}

export default EventDetails;
