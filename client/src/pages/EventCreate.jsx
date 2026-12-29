import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { FaArrowLeft } from "react-icons/fa";
import API_URL from "../config";
import EventForm, { EMPTY_EVENT } from "../components/EventForm";
import { authHeaders, useAuth } from "../context/AuthContext";

/** Used by organizers and admins. An admin's event is public at once; an organizer's is reviewed first. */
function EventCreate() {
  const navigate = useNavigate();
  const { role } = useAuth();
  const isAdmin = role === "admin";
  const [values, setValues] = useState(EMPTY_EVENT);
  const [images, setImages] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    const body = new FormData();
    Object.entries(values).forEach(([key, value]) => body.append(key, value));
    Object.entries(images).forEach(([key, { file, url }]) => {
      if (file) body.append(key, file);
      else if (url?.trim()) body.append(`${key}Url`, url.trim());
    });
    try {
      const { data } = await axios.post(`${API_URL}/api/events/create`, body, {
        headers: { "Content-Type": "multipart/form-data", ...authHeaders() },
      });
      window.dispatchEvent(new Event("wahap_data_changed"));
      navigate(`/${isAdmin ? "admin" : "organizer"}/map/${data.event._id}`, { state: { openPlan: Boolean(images.layoutImage?.file || images.layoutImage?.url?.trim()) } });
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.message || "The event could not be created. Check your connection and try again.");
      setBusy(false);
    }
  };

  return (
    <main className="page">
      <Link className="back-link" to={isAdmin ? "/admin" : "/organizer"}><FaArrowLeft aria-hidden="true" /> Dashboard</Link>
      <div className="page-head">
        <div>
          <h1>Create an event</h1>
          <p>{isAdmin ? "It is public as soon as you create it." : "An admin reviews it before it is public."} The venue map comes next.</p>
        </div>
      </div>
      <EventForm
        values={values} onChange={setValues} images={images} onImages={setImages} onSubmit={submit}
        busy={busy} error={error} submitLabel="Create event and make the map" busyLabel="Creating the event…"
      />
    </main>
  );
}

export default EventCreate;
