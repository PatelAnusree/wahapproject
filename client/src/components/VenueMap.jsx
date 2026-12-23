import { useCallback, useEffect, useState } from "react";
import LegacyVenueMap from "./LegacyVenueMap";
import PublishedMap from "../features/map/visitor/PublishedMap";
import { fetchPublishedMap } from "../features/map/visitor/visitorApi";
import "./VenueMap.css";

/** The organizer's published map, or the older marker map for events that have not published one. */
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
        <button type="button" className="vm-action-btn" onClick={load}>Try again</button>
      </div>
    );
  }
  return state.map
    ? <PublishedMap key={`${eventId}-${state.map.version}`} eventId={eventId} map={state.map} fullView={fullView} />
    : <LegacyVenueMap eventId={eventId} fullView={fullView} />;
}

export default VenueMap;
