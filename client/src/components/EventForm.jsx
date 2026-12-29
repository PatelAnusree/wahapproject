import { useEffect, useState } from "react";
import { EVENT_TYPES, formatTypeLabel } from "../constants/eventTypes";
import { CITIES } from "../constants/cities";
import "./EventForm.css";

export const EMPTY_EVENT = {
  name: "", type: "", city: "", address: "", duration: "", date: "", endDate: "",
  ticketType: "Free", ageLimit: "", language: "", aboutEvent: "",
};

const IMAGES = [
  { key: "eventImage", label: "Card picture", help: "Shown in event lists. Portrait works best, such as 800 × 1000." },
  { key: "bannerImage", label: "Wide picture", help: "Shown at the top of the event page, such as 1600 × 900." },
  { key: "layoutImage", label: "Floor plan", help: "The venue map is made from this picture. You check it before visitors see it." },
];

function ImageField({ label, help, value, onChange }) {
  const { file, url = "" } = value || {};
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!file) {
      setPreview(url);
      return undefined;
    }
    const address = URL.createObjectURL(file);
    setPreview(address);
    return () => URL.revokeObjectURL(address);
  }, [file, url]);

  return (
    <fieldset className="image-field">
      <legend className="field-label">{label}</legend>
      <div className="image-field-preview">{preview ? <img key={preview} src={preview} alt="" /> : <span>No picture yet</span>}</div>
      <label className="btn is-small image-field-file">
        {file ? "Choose another file" : "Upload a file"}
        <input type="file" accept="image/*" aria-label={`Upload: ${label}`} onChange={(e) => e.target.files[0] && onChange({ file: e.target.files[0] })} />
      </label>
      <input className="input" type="url" aria-label={`Link: ${label}`} placeholder="or paste a link" value={url} onChange={(e) => onChange({ url: e.target.value })} />
      <small className="hint">{file ? file.name : help}</small>
    </fieldset>
  );
}

/** The fields of an event, for creating and editing. `images` is left out when editing. */
function EventForm({ values, onChange, images, onImages, onSubmit, busy, error, submitLabel, busyLabel }) {
  const change = (e) => onChange({ ...values, [e.target.name]: e.target.value });
  const bind = (name) => ({ name, value: values[name] || "", onChange: change, className: "input" });
  const type = (values.type || "").toLowerCase();

  return (
    <form className="event-form" onSubmit={onSubmit}>
      <section>
        <h2>The basics</h2>
        <div className="event-form-grid">
          <label className="field is-full"><span>Event name</span><input {...bind("name")} required /></label>
          <label className="field">
            <span>Type</span>
            <select {...bind("type")} value={type} required>
              <option value="">Choose a type</option>
              {type && !EVENT_TYPES.some(({ value }) => value === type) && <option value={type}>{formatTypeLabel(type)}</option>}
              {EVENT_TYPES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Entry</span>
            <select {...bind("ticketType")} value={values.ticketType || "Free"}>
              <option value="Free">Free</option>
              <option value="Paid">Paid ticket</option>
            </select>
          </label>
          <label className="field is-full"><span>Description</span><textarea {...bind("aboutEvent")} rows={5} placeholder="What will people see and do there?" /></label>
        </div>
      </section>

      <section>
        <h2>When and where</h2>
        <div className="event-form-grid">
          <label className="field"><span>First day</span><input type="date" {...bind("date")} required /></label>
          <label className="field"><span>Last day</span><input type="date" {...bind("endDate")} min={values.date || undefined} /><small>Leave empty for a one-day event.</small></label>
          <label className="field">
            <span>City</span>
            <input {...bind("city")} list="event-cities" required />
            <datalist id="event-cities">{CITIES.map((city) => <option key={city} value={city} />)}</datalist>
          </label>
          <label className="field"><span>Duration</span><input {...bind("duration")} placeholder="3 hours" /></label>
          <label className="field is-full"><span>Venue and address</span><input {...bind("address")} /></label>
        </div>
      </section>

      <section>
        <h2>Who it is for</h2>
        <div className="event-form-grid">
          <label className="field"><span>Minimum age</span><input {...bind("ageLimit")} placeholder="Leave empty for all ages" /></label>
          <label className="field"><span>Language</span><input {...bind("language")} placeholder="Telugu, English" /></label>
        </div>
      </section>

      {images && (
        <section>
          <h2>Pictures</h2>
          <div className="event-form-images">
            {IMAGES.map(({ key, label, help }) => (
              <ImageField key={key} label={label} help={help} value={images[key]} onChange={(value) => onImages({ ...images, [key]: value })} />
            ))}
          </div>
        </section>
      )}

      <div className="event-form-end">
        {error && <p className="notice is-error" role="alert">{error}</p>}
        <button type="submit" className="btn is-primary" disabled={busy}>{busy ? busyLabel : submitLabel}</button>
      </div>
    </form>
  );
}

export default EventForm;
