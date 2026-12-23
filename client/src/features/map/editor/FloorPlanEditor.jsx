import { useCallback, useEffect, useState } from "react";
import MapCanvas from "./MapCanvas";
import { errorMessage, fetchDraft, linkPlan, saveMapSize, uploadPlan } from "./mapApi";
import { measureImage } from "./measureImage";
import { assetUrl } from "../shared/assetUrl";
import "./FloorPlanEditor.css";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const SHAPES = [
  { label: "Square", width: 1, height: 1 },
  { label: "Wide 4:3", width: 4, height: 3 },
  { label: "Wide 16:9", width: 16, height: 9 },
  { label: "Tall 3:4", width: 3, height: 4 },
];

const sameShape = (a, b) => Math.abs(a.width / a.height - b.width / b.height) < 0.001;

function FloorPlanEditor({ eventId }) {
  const [draft, setDraft] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [opacity, setOpacity] = useState(0.8);
  const [link, setLink] = useState("");

  const load = useCallback(async () => {
    setLoadError("");
    setDraft(null);
    try {
      let next = await fetchDraft(eventId);
      // A layout given as a link has no known size until a browser has loaded it.
      if (next.source && !next.source.width) {
        try {
          next = await linkPlan(eventId, next.source.url, await measureImage(next.source.url));
        } catch {
          setNotice({ type: "error", text: "The linked floor plan could not be loaded. Upload the image instead." });
        }
      }
      setDraft(next);
    } catch (error) {
      setLoadError(errorMessage(error, "Could not load the floor plan."));
    }
  }, [eventId]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (action, success) => {
    setBusy(true);
    setNotice(null);
    try {
      setDraft(await action());
      setNotice({ type: "success", text: success });
      return true;
    } catch (error) {
      setNotice({ type: "error", text: errorMessage(error, "That image could not be loaded. Check the link.") });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleFile = (e) => {
    const file = e.target.files[0];
    e.target.value = ""; // Allows choosing the same file again.
    if (!file) return;
    if (file.size > MAX_IMAGE_BYTES) {
      setNotice({ type: "error", text: "Image is too large. The limit is 10 MB." });
      return;
    }
    run(() => uploadPlan(eventId, file), "Floor plan saved.");
  };

  const handleLink = async (e) => {
    e.preventDefault();
    const url = link.trim();
    const saved = await run(async () => linkPlan(eventId, url, await measureImage(url)), "Floor plan saved.");
    if (saved) setLink("");
  };

  if (loadError) {
    return (
      <div className="fp-state" role="alert">
        <p>{loadError}</p>
        <button type="button" className="map-save-btn" onClick={load}>Try again</button>
      </div>
    );
  }
  if (!draft) return <div className="fp-state">Loading floor plan…</div>;

  const { source, geometry } = draft;

  return (
    <div className="fp-layout">
      <MapCanvas
        width={geometry.width}
        height={geometry.height}
        imageUrl={source ? assetUrl(source.url) : ""}
        imageOpacity={opacity}
        onImageError={() =>
          setNotice({ type: "error", text: "The floor plan image could not be displayed. Upload it again." })
        }
      />

      <aside className="map-sidebar fp-sidebar">
        <h3>Floor plan</h3>
        <p className="fp-help">
          This is a private draft. Visitors still see the map from the “Live map” tab.
        </p>

        <label className={`map-save-btn fp-upload ${busy ? "is-busy" : ""}`}>
          {busy ? "Saving…" : source ? "Replace image" : "Upload image"}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            onChange={handleFile}
            disabled={busy}
          />
        </label>
        <p className="fp-help">PNG, JPG, WebP or SVG, up to 10 MB.</p>

        <form onSubmit={handleLink}>
          <label htmlFor="fp-link">Or use an image link</label>
          <input
            id="fp-link"
            type="url"
            className="map-input"
            placeholder="https://…"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            required
          />
          <button type="submit" className="fp-secondary" disabled={busy}>Use link</button>
        </form>

        {source ? (
          <>
            <label htmlFor="fp-opacity">Image visibility: {Math.round(opacity * 100)}%</label>
            <input
              id="fp-opacity"
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))}
            />
            {source.width && (
              <p className="fp-help">Original size: {source.width} × {source.height} pixels</p>
            )}
          </>
        ) : (
          <fieldset className="fp-shapes" disabled={busy}>
            <legend>No image? Choose the venue’s shape</legend>
            {SHAPES.map((shape) => (
              <button
                key={shape.label}
                type="button"
                className="fp-secondary"
                aria-pressed={sameShape(shape, geometry)}
                onClick={() =>
                  run(
                    () => saveMapSize(eventId, draft.revision, { width: shape.width, height: shape.height }),
                    "Venue shape saved."
                  )
                }
              >
                {shape.label}
              </button>
            ))}
          </fieldset>
        )}

        {notice && (
          <div
            className={`status-box ${notice.type === "error" ? "status-error" : "status-success"}`}
            role={notice.type === "error" ? "alert" : "status"}
          >
            {notice.text}
          </div>
        )}
      </aside>
    </div>
  );
}

export default FloorPlanEditor;
