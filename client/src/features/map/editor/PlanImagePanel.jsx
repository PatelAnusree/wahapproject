import { useState } from "react";
import { errorMessage, linkPlan, saveDraft, uploadPlan } from "./mapApi";
import { measureImage } from "./measureImage";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const SHAPES = [
  { label: "Square", width: 1, height: 1 },
  { label: "Wide 4:3", width: 4, height: 3 },
  { label: "Wide 16:9", width: 16, height: 9 },
  { label: "Tall 3:4", width: 3, height: 4 },
];

const sameShape = (a, b) => Math.abs(a.width / a.height - b.width / b.height) < 0.001;

/** Upload, link or replace the floor plan, or choose a blank shape. */
function PlanImagePanel({ eventId, plan, opacity, onOpacity, changePlan }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [link, setLink] = useState("");
  const { source } = plan;

  const run = async (action, success) => {
    setBusy(true);
    setNotice(null);
    try {
      await changePlan(action);
      setNotice({ type: "success", text: success });
      return true;
    } catch (error) {
      setNotice({ type: "error", text: errorMessage(error, "That did not work. Check the image and any unsaved changes, then try again.") });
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
    if (await run(async () => linkPlan(eventId, url, await measureImage(url)), "Floor plan saved.")) setLink("");
  };

  return (
    <details className="fp-section" open={!source || undefined}>
      <summary>Floor plan image</summary>
      <label className={`map-save-btn fp-upload ${busy ? "is-busy" : ""}`}>
        {busy ? "Saving…" : source ? "Replace image" : "Upload image"}
        <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={handleFile} disabled={busy} />
      </label>
      <p className="fp-help">PNG, JPG, WebP or SVG, up to 10 MB. Shapes you have drawn stay where they are.</p>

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
        <div className="fp-buttons">
          <button type="submit" className="fp-secondary" disabled={busy}>Use link</button>
        </div>
      </form>

      {source ? (
        <>
          <label htmlFor="fp-opacity">Image visibility: {Math.round(opacity * 100)}%</label>
          <input id="fp-opacity" type="range" min="0" max="1" step="0.05" value={opacity} onChange={(e) => onOpacity(Number(e.target.value))} />
          {source.width && <p className="fp-help">Original size: {source.width} × {source.height} pixels</p>}
        </>
      ) : (
        <fieldset className="fp-shapes" disabled={busy}>
          <legend>No image? Choose the venue’s shape</legend>
          {SHAPES.map(({ label, width, height }) => (
            <button
              key={label}
              type="button"
              className="fp-secondary"
              aria-pressed={sameShape({ width, height }, plan)}
              onClick={() =>
                run((revision, document) => saveDraft(eventId, revision, { width, height, ...document }), "Venue shape saved.")
              }
            >
              {label}
            </button>
          ))}
        </fieldset>
      )}

      {notice && (
        <div className={`status-box ${notice.type === "error" ? "status-error" : "status-success"}`} role={notice.type === "error" ? "alert" : "status"}>
          {notice.text}
        </div>
      )}
    </details>
  );
}

export default PlanImagePanel;
