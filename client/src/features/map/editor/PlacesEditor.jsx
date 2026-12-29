import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import API_URL from "../../../config";
import { authHeaders } from "../../../context/AuthContext";
import { PlaceIcon } from "../render/artwork";
import PublishedMap from "../visitor/PublishedMap";
import { fetchPublishedMap } from "../visitor/visitorApi";
import { errorMessage } from "./mapApi";

const TYPES = [
  ["entry", "Entry"], ["exit", "Exit"], ["stage", "Stage"], ["stall", "Stall"], ["food", "Food"],
  ["game", "Game or ride"], ["restroom", "Restroom"], ["help", "Help desk or first aid"], ["other", "Something else"],
];
const limit = (n) => Math.min(100, Math.max(0, n));

/** Beside the chosen place, or in the emptiest part of the venue. */
const positionFor = (near, stalls) => {
  if (near) return { x: limit(near.x + (near.x < 50 ? 6 : -6)), y: limit(near.y) };
  const spots = [10, 30, 50, 70, 90].flatMap((x) => [15, 50, 85].map((y) => ({ x, y })));
  const room = (spot) => Math.min(...stalls.map(({ x, y }) => Math.hypot(x - spot.x, y - spot.y)), 200);
  return spots.sort((a, b) => room(b) - room(a))[0];
};

/** For events without a floor plan: list the places, and the map arranges itself around them. */
function PlacesEditor({ eventId, onUsePlan }) {
  const [stalls, setStalls] = useState(null);
  const [map, setMap] = useState(null);
  const [form, setForm] = useState({ name: "", type: "entry", near: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const [list, drawn] = await Promise.all([
      axios.get(`${API_URL}/api/stalls/${eventId}`, { headers: authHeaders() }),
      fetchPublishedMap(eventId),
    ]);
    setStalls(list.data);
    if (list.data.some(({ type }) => type === "entry")) setForm((form) => (form.type === "entry" ? { ...form, type: "stall" } : form));
    setMap(drawn && { ...drawn, key: Date.now() });
  }, [eventId]);
  useEffect(() => {
    load().catch((err) => setError(errorMessage(err, "Could not load the map.")));
  }, [load]);

  const run = async (action, failure) => {
    setBusy(true);
    setError("");
    try {
      await action();
      await load();
    } catch (err) {
      setError(errorMessage(err, failure));
    }
    setBusy(false);
  };

  const add = (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return;
    run(async () => {
      const position = positionFor(stalls.find(({ _id }) => _id === form.near), stalls);
      await axios.post(`${API_URL}/api/stalls/add`, { eventId, name, type: form.type, ...position }, { headers: authHeaders() });
      setForm({ name: "", type: form.type === "entry" ? "stall" : form.type, near: form.near });
    }, "The place could not be added.");
  };
  const remove = ({ _id, name }) => {
    if (!window.confirm(`Delete "${name}"?`)) return;
    run(() => axios.delete(`${API_URL}/api/stalls/delete/${_id}`, { headers: authHeaders() }), "Could not delete this place.");
  };
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  return (
    <div className="map-editor-container">
      <div className="map-editor-wrapper">
        {map ? <PublishedMap key={map.key} eventId={eventId} map={map} fullView /> : (
          <div className="vm-notice">
            <p>{stalls ? "Add the first place, and the map draws itself here." : "Loading map…"}</p>
          </div>
        )}
      </div>
      <aside className="map-sidebar places-editor">
        <h3>Places</h3>
        <p className="places-tip">
          Have a picture of the venue layout? <button type="button" className="pm-link" onClick={onUsePlan}>Upload it</button> and the map is made from it.
        </p>
        <form onSubmit={add}>
          <input className="map-input" aria-label="Name" placeholder="Name, such as Chai Point" maxLength={80} value={form.name} onChange={set("name")} />
          <select className="map-select" aria-label="Type" value={form.type} onChange={set("type")}>
            {TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {stalls?.length > 0 && (
            <select className="map-select" aria-label="Where" value={form.near} onChange={set("near")}>
              <option value="">Anywhere with space</option>
              {stalls.map(({ _id, name }) => <option key={_id} value={_id}>{`Near ${name}`}</option>)}
            </select>
          )}
          <button type="submit" className="map-save-btn" disabled={busy || !stalls || !form.name.trim()}>{busy ? "Updating the map…" : "Add to the map"}</button>
        </form>
        {error && <p className="status-box status-error" role="alert">{error}</p>}
        <ul className="places-list">
          {(stalls || []).map((stall) => (
            <li key={stall._id}>
              <PlaceIcon type={stall.type} label={stall.name} />
              <span>{stall.name}</span>
              <button type="button" className="pm-link" disabled={busy} onClick={() => remove(stall)}>Delete</button>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}

export default PlacesEditor;
