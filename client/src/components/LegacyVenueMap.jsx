import React, { useEffect, useState, useCallback } from "react";
import { MapContainer, ImageOverlay, Marker, Popup, Polyline } from "react-leaflet";
import L from "leaflet";
import axios from "axios";
import API_URL from "../config";
import { authHeaders, useAuth } from "../context/AuthContext";
import { markerIcon } from "../features/map/render/markerIcon";
import { PLACE_STYLES, placeStyle } from "../features/map/render/theme";
import "leaflet/dist/leaflet.css";
import "./VenueMap.css";

const BG_SVG = (() => {
  const W = 800, H = 800, rw = 32;
  const xs = [0, 200, 400, 600, W];
  let s = `<rect width="${W}" height="${H}" fill="#dfeae8"/>`;
  
  // Ground patches
  for (let r = 0; r < xs.length - 1; r++) {
    for (let c = 0; c < xs.length - 1; c++) {
      const bx = xs[c] + rw, by = xs[r] + rw;
      const bw = xs[c+1] - xs[c] - rw*2, bh = xs[r+1] - xs[r] - rw*2;
      if (bw > 0 && bh > 0) {
        s += `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="#cfdfdc" rx="12" />`;
      }
    }
  }
  
  // Corridors
  xs.forEach(x => s += `<rect x="${x}" y="0" width="${rw}" height="${H}" fill="#ffffff"/>`);
  xs.forEach(y => s += `<rect x="0" y="${y}" width="${W}" height="${rw}" fill="#ffffff"/>`);
  s += `<rect x="${W-rw}" y="0" width="${rw}" height="${H}" fill="#ffffff"/>`;
  s += `<rect x="0" y="${H-rw}" width="${W}" height="${rw}" fill="#ffffff"/>`;
  
  // Decorative trees
  const rng = (seed, mx) => (Math.sin(seed * 9.341) * 0.5 + 0.5) * mx;
  for (let i = 0; i < 90; i++) {
    const sx = rng(i*7+1,W), sy = rng(i*13+3,H);
    const onPath = xs.some(x => Math.abs(x + rw/2 - sx) < rw/2 + 8) || xs.some(y => Math.abs(y + rw/2 - sy) < rw/2 + 8);
    if (!onPath) {
      s += `<ellipse cx="${sx}" cy="${sy+6}" rx="7" ry="3" fill="#9fb8b4" opacity="0.6"/>`;
      s += `<rect x="${sx-1.5}" y="${sy-4}" width="3" height="10" fill="#6e8f8b" rx="1"/>`;
      s += `<path d="M${sx-7},${sy-1} Q${sx},${sy-16} ${sx+7},${sy-1} Z" fill="#86ab9f" />`;
    }
  }
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">${s}</svg>`);
})();

const MAP_BOUNDS = [[0, 0], [100, 100]];

function buildRoutes(from, to) {
  // Corridor snap centers (in the 100-unit map space)
  const snap = [12.5, 37.5, 62.5, 87.5];
  const near = (v) => snap.reduce((p, c) => Math.abs(c-v) < Math.abs(p-v) ? c : p);
  const midX = near((from.x + to.x) / 2);
  const midY = near((from.y + to.y) / 2);
  // Each point is stored as [lat, lng] = [100-y, x] for Leaflet
  // Route 1: horizontal first (bend at midX)
  const p1 = [
    [100 - from.y, from.x],
    [100 - from.y, midX],
    [100 - to.y,   midX],
    [100 - to.y,   to.x],
  ];
  // Route 2: vertical first (bend at midY)
  const p2 = [
    [100 - from.y, from.x],
    [100 - midY,   from.x],
    [100 - midY,   to.x],
    [100 - to.y,   to.x],
  ];
  const diffX = Math.abs(from.x - to.x);
  const diffY = Math.abs(from.y - to.y);
  return (diffX > 1 && diffY > 1) ? [p1, p2] : [p1];
}

const LegacyVenueMap = ({ eventId, fullView = false }) => {
  const [stalls, setStalls]             = useState([]);
  const [loading, setLoading]           = useState(true);
  const [feedback, setFeedback]         = useState("");
  const [feedbackList, setFeedbackList] = useState([]);
  const [routeStart, setRouteStart]     = useState(null);
  const [routeEnd, setRouteEnd]         = useState(null);
  const [visitedIds, setVisitedIds]     = useState(() => {
    try { return JSON.parse(localStorage.getItem("vm_visited_" + eventId) || "[]"); }
    catch { return []; }
  });
  const [error, setError]               = useState("");
  const { user }                        = useAuth();
  const [map, setMap]                   = useState(null);

  useEffect(() => {
    if (!eventId) { setLoading(false); return; }
    axios.get(`${API_URL}/api/stalls/${eventId}`, { headers: authHeaders() })
      .then(r => { 
        setStalls(r.data); 
        const e = r.data.find(s => s.type === "entry"); 
        if (e) setRouteStart(e); 
      })
      .catch(console.error).finally(() => setLoading(false));
  }, [eventId]);

  const handleAutoFit = useCallback(() => {
    if (map && stalls.length > 0) {
      const latLngs = stalls.map(s => [100 - s.y, s.x]);
      const contentBounds = L.latLngBounds(latLngs);
      if (latLngs.length === 1) {
        contentBounds.extend([latLngs[0][0] + 5, latLngs[0][1] + 5]);
        contentBounds.extend([latLngs[0][0] - 5, latLngs[0][1] - 5]);
      } else {
        contentBounds.extend(MAP_BOUNDS);
      }
      const padding = window.innerWidth < 768 ? [8, 8] : [32, 32];
      map.flyToBounds(contentBounds, { padding, duration: 1.2 });
    }
  }, [map, stalls]);

  useEffect(() => {
    handleAutoFit();
  }, [handleAutoFit]);

  useEffect(() => {
    if (map) {
      map.on('popupclose', handleAutoFit);
      return () => { map.off('popupclose', handleAutoFit); };
    }
  }, [map, handleAutoFit]);

  // Handle window resize
  useEffect(() => {
    const handleResize = () => map?.invalidateSize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [map]);

  const fetchFeedback = (sid) => axios.get(`${API_URL}/api/visits/feedback/${sid}`).then(r => setFeedbackList(r.data)).catch(console.error);
  const handleSetEnd   = (stall) => { setRouteEnd(stall === routeEnd ? null : stall); };
  const handleVisit = async (stall) => {
    setError("");
    try {
      await axios.post(`${API_URL}/api/visits/record`, { username: user?.name || "Visitor", stallId: stall._id, eventId, feedback: feedback.trim() }, { headers: authHeaders() });
    } catch {
      setError("Your comment could not be sent. Please try again.");
      return;
    }
    const updated = [...new Set([...visitedIds, stall._id])];
    setVisitedIds(updated);
    localStorage.setItem("vm_visited_" + eventId, JSON.stringify(updated));
    setFeedback("");
    fetchFeedback(stall._id);
  };

  // Show all stalls on the active route path
  const getStallsOnPath = () => {
    if (!routeStart || !routeEnd) return [];
    const snap = [12.5, 37.5, 62.5, 87.5];
    const near = (v) => snap.reduce((p, c) => Math.abs(c-v) < Math.abs(p-v) ? c : p);
    
    const startX = routeStart.x, startY = routeStart.y;
    const endX = routeEnd.x, endY = routeEnd.y;
    const midX = near((startX + endX) / 2);
    
    // Get all stalls that are roughly along the path
    const stallsOnPath = stalls.filter(s => {
      if (s._id === routeStart._id || s._id === routeEnd._id) return true;
      
      // Check if stall is along horizontal journey
      if (Math.abs(s.y - startY) < 5 && Math.min(startX, endX) - 10 <= s.x && s.x <= Math.max(startX, endX) + 10) return true;
      
      // Check if stall is along vertical journey
      if (Math.abs(s.x - midX) < 5 && Math.min(startY, endY) - 10 <= s.y && s.y <= Math.max(startY, endY) + 10) return true;
      
      return false;
    });
    
    return stallsOnPath.map(s => s._id);
  };

  const stallsOnActivePath = getStallsOnPath();

  const allPaths = routeStart && !routeEnd
    ? stalls.filter(s => s._id !== routeStart._id).flatMap(s =>
        buildRoutes(routeStart, s).map((pts, idx) => ({
          id: `${s._id}-${idx}`, pts,
        })))
    : [];

  const activeRoutes = routeEnd && routeStart ? buildRoutes(routeStart, routeEnd) : [];

  if (loading) return <div className="vm-notice" role="status">Loading the venue map…</div>;
  if (!stalls.length) return <div className="vm-notice">The organizer has not added a map for this event yet.</div>;

  const types = [...new Set(stalls.map((stall) => stall.type))];
  return (
    <div className={`vm-wrapper ${fullView ? "vm-full" : ""}`}>
      <div className="vm-bar">
        <ul className="vm-legend" aria-label="Key">
          {types.map((type) => <li key={type}>{placeStyle(type).icon} {PLACE_STYLES[type] ? placeStyle(type).label : type}</li>)}
        </ul>
        <span className="vm-progress">Visited {visitedIds.length} of {stalls.length}</span>
        {routeEnd && <button type="button" className="btn is-small" onClick={() => setRouteEnd(null)}>Clear route</button>}
      </div>

      <MapContainer 
        crs={L.CRS.Simple} 
        bounds={MAP_BOUNDS}
        className="vm-container"
        zoomControl
        zoomSnap={0.25}
        scrollWheelZoom={false}
        ref={setMap}>

        <ImageOverlay url={BG_SVG} bounds={MAP_BOUNDS} />

        {/* Faint paths to every place until a destination is chosen */}
        {!routeEnd && allPaths.map((path) => (
          <Polyline key={path.id} positions={path.pts} pathOptions={{ color: "#0b6e75", weight: 2, opacity: 0.3, dashArray: "4 8" }} />
        ))}

        {activeRoutes.map((pts, idx) => (
          <React.Fragment key={idx}>
            <Polyline positions={pts} pathOptions={{ color: "#ffffff", weight: 12, lineCap: "round", lineJoin: "round" }} />
            <Polyline positions={pts} pathOptions={{ color: "#c81d64", weight: 7, lineCap: "round", lineJoin: "round" }} />
          </React.Fragment>
        ))}

        {stalls.map((s, i) => (
          <Marker key={i} position={[100-s.y, s.x]}
            icon={markerIcon({
              type: s.type,
              name: s.name,
              visited: visitedIds.includes(s._id),
              active: routeEnd?._id === s._id || routeStart?._id === s._id,
              onPath: stallsOnActivePath.includes(s._id),
            })}
            eventHandlers={{ click: () => fetchFeedback(s._id) }}>
            <Popup maxWidth={280} minWidth={250} autoPan={true} autoPanPadding={[20, 100]}>
              <div className="vm-popup">
                <h3>{s.name}</h3>
                <p>{placeStyle(s.type).label}{visitedIds.includes(s._id) && ", visited"}</p>
                <div className="row">
                  <button type="button" className="btn is-small is-primary" onClick={() => handleSetEnd(s)}>{routeEnd?._id === s._id ? "Clear route" : "Directions"}</button>
                  <button type="button" className="btn is-small" disabled={routeStart?._id === s._id} onClick={() => setRouteStart(s)}>{routeStart?._id === s._id ? "You are here" : "I am here"}</button>
                </div>
                <strong>Comments</strong>
                {feedbackList.length === 0 ? <p>No comments yet.</p> : (
                  <ul>{feedbackList.map((f, j) => <li key={j}><strong>{f.username}</strong> {f.feedback}</li>)}</ul>
                )}
                <textarea className="input" aria-label="Your comment" rows={2} placeholder="Been here? Share your experience" value={feedback} onChange={(e) => setFeedback(e.target.value)} />
                <button type="button" className="btn is-small is-wide" disabled={!feedback.trim()} onClick={() => handleVisit(s)}>Mark visited and send</button>
                {error && <p role="alert">{error}</p>}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
};

export default LegacyVenueMap;
