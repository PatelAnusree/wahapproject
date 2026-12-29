import { useCallback, useEffect, useState } from "react";
import PublishedMap from "../features/map/visitor/PublishedMap";
import { fetchPublishedMap } from "../features/map/visitor/visitorApi";
import "./VenueMap.css";

/** The organizer's published map, or the one drawn from the event's list of places. */
function VenueMap({ eventId, fullView = false }) {
  const [state, setState] = useState({ status: "loading" });

  const load = useCallback(() => {
    let current = true;
    setState({ status: "loading" });
    fetchPublishedMap(eventId).then(
      (map) => current && setState({ status: "ready", map }),
      () => current && setState({ status: "error" })
    );
    return () => {
      current = false;
    };
  }, [eventId]);
  useEffect(() => load(), [load]);

  if (state.status === "loading") return <div className="vm-notice" role="status">Loading the venue map…</div>;
  if (state.status === "error") {
    return (
      <div className="vm-notice" role="alert">
        <p>The venue map could not be loaded.</p>
        <button type="button" className="btn is-small" onClick={load}>Try again</button>
      </div>
    );
  }
  return state.map
    ? <PublishedMap key={`${eventId}-${state.map.version}`} eventId={eventId} map={state.map} fullView={fullView} />
    : <div className="vm-notice">The organizer has not added a map for this event yet.</div>;
}

export default VenueMap;
