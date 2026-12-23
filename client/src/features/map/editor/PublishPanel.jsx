import { useEffect, useMemo, useState } from "react";
import RouteSummary from "../nav/RouteSummary";
import { buildRoute } from "../nav/route";
import { featureName } from "../render/theme";

const Findings = ({ title, items, className, onSelect }) =>
  items.length > 0 && (
    <>
      <p className="fp-help"><strong>{title}</strong></p>
      <ul className={`fp-issues ${className}`}>
        {items.map(({ code, message, featureId }, i) => (
          <li key={`${code}-${featureId}-${i}`}>
            {featureId ? <button type="button" onClick={() => onSelect(featureId)}>{message}</button> : <span>{message}</span>}
          </li>
        ))}
      </ul>
    </>
  );

/** Check, try routes on, and publish the map. `check` is null until the current map was checked. */
export function PublishPanel({ check, busy, notice, versions, onCheck, onPublish, onRestore, onSelect, showWalkable, onShowWalkable }) {
  const ready = check && check.errors.length === 0;
  const published = versions.find((version) => version.active);
  return (
    <section className="fp-section" aria-label="Publish">
      <h4>Publish</h4>
      <p className="fp-help">
        {published
          ? `Version ${published.version} was published on ${new Date(published.publishedAt).toLocaleString()}.`
          : "This map has not been published yet."}
      </p>
      <div className="fp-buttons">
        <button type="button" className="fp-secondary" onClick={onCheck} disabled={busy}>Check map</button>
        <button type="button" className="fp-secondary is-primary" onClick={onPublish} disabled={busy}>Publish map</button>
      </div>
      {notice && <p className={`status-box ${notice.type === "error" ? "status-error" : "status-success"}`} role="status">{notice.text}</p>}
      {check && (
        <>
          {ready && <p className="fp-help">✅ Every place can be reached from the entry.</p>}
          <Findings title="Fix before publishing" items={check.errors} className="" onSelect={onSelect} />
          <Findings title="Worth a look" items={check.warnings} className="is-warning" onSelect={onSelect} />
          <label className="fp-check">
            <input type="checkbox" checked={showWalkable} onChange={(e) => onShowWalkable(e.target.checked)} /> Show where people can walk
          </label>
        </>
      )}
      {versions.length > 1 && (
        <details>
          <summary>Earlier versions</summary>
          <ul className="fp-versions">
            {versions.filter((version) => !version.active).map(({ version, publishedAt, publishedBy }) => (
              <li key={version}>
                <span>Version {version}, {new Date(publishedAt).toLocaleDateString()} by {publishedBy}</span>
                <button type="button" className="fp-secondary" disabled={busy} onClick={() => onRestore(version)}>Edit this one</button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

/** Try routes the way visitors will use them. */
export function RoutePanel({ nav, features, metersPerUnit, onRoute }) {
  const places = useMemo(() => features.filter((feature) => feature.kind === "place"), [features]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const has = (id) => places.some((place) => place.id === id);
  const start = has(from) ? from : places.find((place) => place.placeType === "entry")?.id || "";
  const end = has(to) ? to : "";

  const route = useMemo(
    () => (nav && start && end ? buildRoute(nav, start, end, metersPerUnit) : null),
    [nav, start, end, metersPerUnit]
  );
  useEffect(() => {
    onRoute(route?.found ? route.points : null);
    return () => onRoute(null);
  }, [route, onRoute]);

  if (!nav) return null;
  const options = places.map((place) => <option key={place.id} value={place.id}>{featureName(place)}</option>);

  return (
    <section className="fp-section" aria-label="Try a route">
      <h4>Try a route</h4>
      <label>From<select className="map-input" value={start} onChange={(e) => setFrom(e.target.value)}>{options}</select></label>
      <label>
        To
        <select className="map-input" value={end} onChange={(e) => setTo(e.target.value)}>
          <option value="">Choose a place</option>
          {options}
        </select>
      </label>
      {route && <RouteSummary route={route} from={start} to={end} nav={nav} features={places} metersPerUnit={metersPerUnit} />}
    </section>
  );
}

/** How the route grid is built. Most venues never need to change these. */
export function RouteSettings({ nav, onChange }) {
  const set = (values) => onChange({ ...nav, ...values });
  return (
    <details className="fp-section">
      <summary>Route settings</summary>
      <label>
        Detail
        <select className="map-input" value={nav.cellSize} onChange={(e) => set({ cellSize: Number(e.target.value) })}>
          <option value={10}>Coarse, for very large venues</option>
          <option value={5}>Normal</option>
          <option value={2.5}>Fine, for narrow corridors</option>
        </select>
      </label>
      <label>
        Distance kept from walls and stalls
        <select className="map-input" value={nav.clearance} onChange={(e) => set({ clearance: Number(e.target.value) })}>
          {[...new Set([0, 4, 8, 12, nav.clearance])].sort((a, b) => a - b).map((value) => (
            <option key={value} value={value}>{value === 0 ? "None" : value === 4 ? "Small" : value === 8 ? "Medium" : value === 12 ? "Large" : value}</option>
          ))}
        </select>
      </label>
      <label className="fp-check">
        <input type="checkbox" checked={nav.movement === 8} onChange={(e) => set({ movement: e.target.checked ? 8 : 4 })} /> Allow diagonal walking
      </label>
    </details>
  );
}
