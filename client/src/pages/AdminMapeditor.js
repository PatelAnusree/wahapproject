import { useState, useEffect } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import FloorPlanEditor from "../features/map/editor/FloorPlanEditor";
import PlacesEditor from "../features/map/editor/PlacesEditor";
import PublishedMap from "../features/map/visitor/PublishedMap";
import { fetchPublishedMap } from "../features/map/visitor/visitorApi";
import "./AdminMapeditor.css";
import "../components/VenueMap.css";

/** What visitors see now: the published plan, or the map drawn from the list of places. */
function LiveTab({ eventId, onUsePlan }) {
  const [map, setMap] = useState(undefined);
  useEffect(() => {
    let current = true;
    fetchPublishedMap(eventId).then(
      (published) => current && setMap(published),
      () => current && setMap(false)
    );
    return () => {
      current = false;
    };
  }, [eventId]);

  if (map === undefined) return <div className="fp-state">Loading map…</div>;
  if (map === false) return <div className="fp-state" role="alert">The map could not be loaded. Check your connection and open this tab again.</div>;
  if (!map || map.fromMarkers) return <PlacesEditor eventId={eventId} onUsePlan={onUsePlan} />;
  return (
    <div className="live-published">
      <p>This is version {map.version}, exactly as visitors see it. To change it, open “Floor plan (draft)” and publish again.</p>
      <div className="live-published-map"><PublishedMap eventId={eventId} map={map} fullView /></div>
    </div>
  );
}

const TABS = [
  { key: "live", label: "Live map" },
  { key: "plan", label: "Floor plan (draft)" },
];

function AdminMapEditor() {
  const { eventId } = useParams();
  const { role } = useAuth();
  const navigate = useNavigate();
  // Straight to the plan when the event was just created with a layout picture.
  const startWithPlan = Boolean(useLocation().state?.openPlan);
  const [tab, setTab] = useState(startWithPlan ? "plan" : "live");
  const [planOpened, setPlanOpened] = useState(startWithPlan);

  const openTab = (key) => {
    setTab(key);
    if (key === "plan") setPlanOpened(true);
  };

  return (
    <div className="map-editor-page">
      <div className="map-editor-bar">
        <button type="button" onClick={() => navigate(role === "admin" ? "/admin" : "/organizer")}>
          Back to dashboard
        </button>
        <div className="map-editor-tabs" role="tablist" aria-label="Map editor">
          {TABS.map(({ key, label }) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => openTab(key)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {tab === "live" && <LiveTab key={eventId} eventId={eventId} onUsePlan={() => openTab("plan")} />}
      {/* Kept open once visited, so undo history and unsaved work survive switching tabs. */}
      {planOpened && (
        <div className="fp-panel" hidden={tab !== "plan"}>
          <FloorPlanEditor key={eventId} eventId={eventId} active={tab === "plan"} />
        </div>
      )}
    </div>
  );
}

export default AdminMapEditor;
