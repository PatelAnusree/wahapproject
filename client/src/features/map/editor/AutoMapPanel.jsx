import { assetUrl } from "../shared/assetUrl";

/** Builds the map from the uploaded picture, and says what was found. */
function AutoMapPanel({ source, hasMap, auto, picking, onBuild, onPick }) {
  if (!source || !assetUrl(source.url)) return null;
  const { busy, result, error } = auto;
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  return (
    <section className="fp-section" aria-label="Automatic map">
      <h4>Map from your picture</h4>
      {busy ? <p className="fp-help" role="status">{busy}</p> : (
        <>
          {!result && !error && <p className="fp-help">Walkways, stalls, trees and obstacles are found for you, and names are read from the picture.</p>}
          {error && <p className="status-box status-error" role="alert">{error}</p>}
          {result && (
            <div className="status-box status-success" role="status">
              Found {count(result.summary.places, "place", "places")}, {count(result.summary.obstacles, "obstacle", "obstacles")} and {count(result.summary.trees, "tree", "trees")}. Check them before publishing.
            </div>
          )}
          {result?.notes.map((note) => <p key={note} className="fp-help">{note}</p>)}
          {picking && <p className="status-box" role="status">Click a walkway on the plan.</p>}
          <div className="fp-buttons">
            <button type="button" className={`fp-secondary ${hasMap ? "" : "is-primary"}`} onClick={() => onBuild()}>{hasMap ? "Build it again" : "Build the map"}</button>
            <button type="button" className="fp-secondary" aria-pressed={picking} onClick={onPick}>Point at a walkway</button>
          </div>
          {hasMap && <p className="fp-help">Building again replaces the drawing. Undo brings it back.</p>}
        </>
      )}
    </section>
  );
}

export default AutoMapPanel;
