import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { useSearchParams } from "react-router-dom";
import API_URL from "../config";
import EventCard, { EventCardsLoading } from "../components/EventCard";
import { ALL_CITIES, getCity, onCityChange, setCity } from "../constants/cities";
import { EVENT_TYPES, formatTypeLabel, normalizeType } from "../constants/eventTypes";
import { byDate } from "../utils/events";

function EventList() {
  const [params, setParams] = useSearchParams();
  const [chosenCity, setChosenCity] = useState(getCity);
  const [events, setEvents] = useState([]);
  const [status, setStatus] = useState("loading");

  const city = params.get("city") || chosenCity;
  const type = normalizeType(params.get("type") || "");
  const search = params.get("query") || "";

  useEffect(() => onCityChange(() => setChosenCity(getCity())), []);

  const load = useCallback(() => {
    let current = true;
    const query = new URLSearchParams();
    if (city !== ALL_CITIES) query.set("city", city);
    if (type) query.set("type", type);
    if (search) query.set("query", search);
    axios.get(`${API_URL}/api/events${query.toString() ? `?${query}` : ""}`).then(
      ({ data }) => {
        if (!current) return; // An answer to an earlier search must not replace this one.
        setEvents([...data].sort(byDate));
        setStatus("ready");
      },
      (err) => {
        if (!current) return;
        console.error("Failed to load events:", err);
        setStatus("error");
      }
    );
    return () => {
      current = false;
    };
  }, [city, type, search]);

  useEffect(() => {
    setStatus("loading");
    const cancel = load();
    window.addEventListener("wahap_data_changed", load);
    return () => {
      cancel();
      window.removeEventListener("wahap_data_changed", load);
    };
  }, [load]);

  const chooseType = (value) => {
    const next = new URLSearchParams(params);
    if (value) next.set("type", value);
    else next.delete("type");
    setParams(next);
  };
  const showEverything = () => {
    setCity(ALL_CITIES);
    setParams({});
  };

  const filtered = type || search || city !== ALL_CITIES;
  const title = `${type ? formatTypeLabel(type) : "Events"}${city === ALL_CITIES ? "" : ` in ${city}`}`;
  const known = EVENT_TYPES.some(({ value }) => value === type);

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>{title}</h1>
          <p role="status">
            {status === "ready" && `${events.length} ${events.length === 1 ? "event" : "events"}${search ? ` for “${search}”` : ""}`}
            {status === "loading" && "Loading…"}
          </p>
        </div>
        <label className="field">
          <span>Type</span>
          <select className="input" value={type} onChange={(e) => chooseType(e.target.value)}>
            <option value="">All types</option>
            {type && !known && <option value={type}>{formatTypeLabel(type)}</option>}
            {EVENT_TYPES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>

      {status === "loading" && <EventCardsLoading />}
      {status === "error" && (
        <div className="empty" role="alert">
          <h2>Events could not be loaded</h2>
          <p>Check your connection, then try again.</p>
          <button type="button" className="btn is-primary" onClick={() => { setStatus("loading"); load(); }}>Try again</button>
        </div>
      )}
      {status === "ready" && !events.length && (
        <div className="empty">
          <h2>{filtered ? "No events match" : "No events yet"}</h2>
          <p>{filtered ? "Try another word, type or city." : "New events appear here as soon as they are approved."}</p>
          {filtered && <button type="button" className="btn is-primary" onClick={showEverything}>Show all events</button>}
        </div>
      )}
      {status === "ready" && events.length > 0 && <div className="event-grid">{events.map((event) => <EventCard key={event._id} event={event} />)}</div>}
    </main>
  );
}

export default EventList;
