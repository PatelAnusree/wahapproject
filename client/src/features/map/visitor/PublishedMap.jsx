import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, SVGOverlay, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import PlaceFeedback from "./PlaceFeedback";
import RouteSummary from "../nav/RouteSummary";
import { buildRoute } from "../nav/route";
import RouteLine from "../render/RouteLine";
import { PlaceIcon } from "../render/artwork";
import VenueSvg from "../render/VenueSvg";
import { featureName, isGate, placeStyle } from "../render/theme";
import { boundsOf, shapeBounds, shapePoints } from "../shared/geometry";
import { toLatLngBounds } from "./mapCoords";
import "./PublishedMap.css";

const visitedKey = (eventId) => `vm_visited_${eventId}`;
const readVisited = (eventId) => {
  try {
    return JSON.parse(localStorage.getItem(visitedKey(eventId)) || "[]");
  } catch {
    return [];
  }
};

/** Everything drawn inside Leaflet. Sizes follow the zoom level. */
function MapDrawing({ geometry, bounds, route, selected, focus, onSelect }) {
  const map = useMap();
  const [scale, setScale] = useState(1);
  const updateScale = useCallback(() => setScale(map.getZoomScale(map.getZoom(), 0)), [map]);

  useMapEvents({
    zoomend: updateScale,
    click: (e) => {
      const id = e.originalEvent.target.closest?.("[data-feature]")?.dataset.feature;
      onSelect(geometry.features.some((feature) => feature.id === id && feature.kind === "place") ? id : null);
    },
  });

  const fitAll = useCallback(() => {
    map.invalidateSize({ animate: false });
    map.setMinZoom(-10);
    const whole = map.getBoundsZoom(bounds, false, L.point(16, 72));
    map.setMinZoom(whole - 0.5);
    map.fitBounds(bounds, { paddingTopLeft: [8, 8], paddingBottomRight: [8, 64], animate: false });
    updateScale();
  }, [map, bounds, updateScale]);

  // The panel and the window can change the map's size.
  useEffect(() => {
    fitAll();
    const container = map.getContainer();
    let width = container.clientWidth;
    const observer = new ResizeObserver(() => {
      if (container.clientWidth !== width) {
        width = container.clientWidth;
        fitAll();
      } else map.invalidateSize();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [map, fitAll]);

  useEffect(() => {
    if (focus) map.flyToBounds(toLatLngBounds(focus, geometry), { padding: [70, 70], maxZoom: 0.75, duration: 0.6 });
  }, [map, focus, geometry]);

  return (
    <SVGOverlay bounds={bounds} interactive attributes={{ viewBox: `0 0 ${geometry.width} ${geometry.height}`, role: "img", "aria-label": "Venue map" }}>
      <VenueSvg features={geometry.features} width={geometry.width} height={geometry.height} scale={scale} />
      {selected && (
        <polygon
          points={shapePoints(selected.shape).map((point) => point.join()).join(" ")}
          fill="none"
          stroke="#c81d64"
          strokeWidth={4 / scale}
          strokeLinejoin="round"
          pointerEvents="none"
        />
      )}
      {route?.found && <RouteLine points={route.points} scale={scale} />}
    </SVGOverlay>
  );
}

const PlaceOptions = ({ places }) =>
  places.map((place) => <option key={place.id} value={place.id}>{featureName(place)}</option>);

/** The map visitors use: find a place, see its details, and get directions. */
function PublishedMap({ eventId, map, fullView }) {
  const { geometry, nav } = map;
  const places = useMemo(() => geometry.features.filter((feature) => feature.kind === "place"), [geometry]);
  const byId = useCallback((id) => places.find((place) => place.id === id) || null, [places]);
  const bounds = useMemo(() => toLatLngBounds({ left: 0, top: 0, right: geometry.width, bottom: geometry.height }, geometry), [geometry]);

  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [startId, setStartId] = useState(() => places.find((place) => place.placeType === "entry")?.id || "");
  const [endId, setEndId] = useState("");
  const [focus, setFocus] = useState(null);
  const [visited, setVisited] = useState(() => readVisited(eventId));
  const panelRef = useRef(null);

  const route = useMemo(
    () => (startId && endId ? buildRoute(nav, startId, endId, geometry.metersPerUnit) : null),
    [nav, startId, endId, geometry.metersPerUnit]
  );
  useEffect(() => {
    if (route?.found) setFocus(boundsOf(route.points));
  }, [route]);

  const selected = byId(selectedId);
  const select = useCallback((id) => {
    setSelectedId(id);
    if (id) panelRef.current?.scrollTo?.({ top: 0 });
  }, []);
  const openFromList = (place) => {
    select(place.id);
    setFocus(shapeBounds(place.shape));
  };
  const directionsTo = (id) => {
    // Going to the place you are starting from makes no sense, so start at the entry instead.
    if (id === startId) setStartId(places.find((place) => place.placeType === "entry" && place.id !== id)?.id || "");
    setEndId(id);
    select(null);
  };

  const markVisited = () => {
    const next = [...new Set([...visited, selected.stallId])];
    setVisited(next);
    try {
      localStorage.setItem(visitedKey(eventId), JSON.stringify(next));
    } catch {
      /* Private browsing: remembered until the page closes. */
    }
  };

  const text = search.trim().toLowerCase();
  const found = places.filter(
    (place) => !text || featureName(place).toLowerCase().includes(text) || placeStyle(place.placeType).label.toLowerCase().includes(text)
  );

  return (
    <div className={`pm-shell ${fullView ? "is-full" : ""}`}>
      <div className="pm-stage">
        <MapContainer
          className="pm-map"
          crs={L.CRS.Simple}
          bounds={bounds}
          maxBounds={L.latLngBounds(bounds).pad(0.3)}
          maxZoom={3}
          minZoom={-10}
          zoomSnap={0.25}
          zoomDelta={0.5}
          scrollWheelZoom={fullView}
          attributionControl={false}
        >
          <MapDrawing geometry={geometry} bounds={bounds} route={route} selected={selected} focus={focus} onSelect={select} />
        </MapContainer>
        <button type="button" className="pm-button pm-whole" onClick={() => setFocus({ left: 0, top: 0, right: geometry.width, bottom: geometry.height })}>
          Whole map
        </button>
      </div>

      <aside className="pm-panel" ref={panelRef} aria-label="Places and directions">
        {selected ? (
          <section>
            <button type="button" className="pm-link" onClick={() => select(null)}>All places</button>
            <h3 className="pm-title"><PlaceIcon type={selected.placeType} label={selected.label} size={30} /> {featureName(selected)}</h3>
            <p className="pm-muted">
              {placeStyle(selected.placeType).label}
              {visited.includes(selected.stallId) && ", visited"}
            </p>
            <div className="pm-row">
              <button type="button" className="pm-button is-primary" onClick={() => directionsTo(selected.id)}>Directions</button>
              <button
                type="button"
                className="pm-button"
                onClick={() => {
                  setStartId(selected.id);
                  if (endId === selected.id) setEndId("");
                  select(null);
                }}
              >
                I am here
              </button>
            </div>
            {selected.stallId && !isGate(selected.placeType) && (
              <PlaceFeedback eventId={eventId} stallId={selected.stallId} onSent={markVisited} />
            )}
          </section>
        ) : (
          <>
            <section>
              <h3>Directions</h3>
              <label>
                From
                <select value={startId} onChange={(e) => setStartId(e.target.value)}>
                  <option value="">Choose where you are</option>
                  <PlaceOptions places={places} />
                </select>
              </label>
              <label>
                To
                <select value={endId} onChange={(e) => setEndId(e.target.value)}>
                  <option value="">Choose a place</option>
                  <PlaceOptions places={places} />
                </select>
              </label>
              {route && (
                <>
                  <RouteSummary route={route} from={startId} to={endId} nav={nav} features={places} metersPerUnit={geometry.metersPerUnit} />
                  <button type="button" className="pm-button" onClick={() => setEndId("")}>Clear route</button>
                </>
              )}
            </section>
            <section>
              <h3>Places</h3>
              <input type="search" aria-label="Find a place" placeholder="Find a stall, food, restrooms…" value={search} onChange={(e) => setSearch(e.target.value)} />
              {found.length ? (
                <ul className="pm-places">
                  {found.map((place) => (
                    <li key={place.id}>
                      <button type="button" onClick={() => openFromList(place)}>
                        <PlaceIcon type={place.placeType} label={place.label} />
                        <span>{featureName(place)}</span>
                        {visited.includes(place.stallId) && <span className="pm-muted">✔ Visited</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="pm-muted">Nothing matches “{search.trim()}”.</p>
              )}
            </section>
          </>
        )}
      </aside>
    </div>
  );
}

export default PublishedMap;
