import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import axios from "axios";
import { FaArrowLeft } from "react-icons/fa";
import VenueMap from "../components/VenueMap";
import API_URL from "../config";
import { authHeaders } from "../context/AuthContext";
import "./EventMap.css";

function EventMap() {
  const { id } = useParams();
  const [event, setEvent] = useState(null);

  useEffect(() => {
    axios.get(`${API_URL}/api/events/${id}`, { headers: authHeaders() })
      .then((res) => setEvent(res.data))
      .catch((err) => console.error(err));
  }, [id]);

  return (
    <main className="full-map-page">
      <header className="full-map-header">
        <Link className="btn is-small" to={`/event/${id}`}><FaArrowLeft aria-hidden="true" /> Event</Link>
        <h1>{event ? event.name : "Venue map"}</h1>
      </header>
      <div className="full-map-canvas"><VenueMap eventId={id} fullView /></div>
    </main>
  );
}

export default EventMap;
