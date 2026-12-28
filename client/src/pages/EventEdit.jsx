import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { FaArrowLeft } from "react-icons/fa";
import API_URL from "../config";
import EventForm from "../components/EventForm";
import { authHeaders, useAuth } from "../context/AuthContext";

const day = (value) => (value ? value.split("T")[0] : "");

/** Used by organizers for their own events, and by admins for any event. */
function EventEdit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { role } = useAuth();
  const isAdmin = role === "admin";
  const dashboard = isAdmin ? "/admin" : "/organizer";
  const [values, setValues] = useState(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    axios.get(`${API_URL}/api/events/${id}`, { headers: authHeaders() }).then(
      ({ data }) => setValues({ ...data, date: day(data.date), endDate: day(data.endDate) }),
      (err) => {
        console.error("Failed to load the event:", err);
        setFailed(true);
      }
    );
  }, [id]);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await axios.put(`${API_URL}/api/events/${id}`, values, { headers: authHeaders() });
      window.dispatchEvent(new Event("wahap_data_changed"));
      navigate(dashboard);
    } catch (err) {
      setError(err.response?.data?.message || "Your changes could not be saved. Check your connection and try again.");
      setBusy(false);
    }
  };

  if (!values && !failed) return <main className="loading" role="status">Loading event…</main>;
  return (
    <main className="page">
      <Link className="back-link" to={dashboard}><FaArrowLeft aria-hidden="true" /> Dashboard</Link>
      {failed ? (
        <div className="empty" role="alert">
          <h1>The event could not be loaded</h1>
          <p>Check your connection, then open this page again.</p>
        </div>
      ) : (
        <>
          <div className="page-head">
            <div>
              <h1>Edit event</h1>
              <p>{isAdmin ? "Changes are public as soon as you save." : "An admin reviews your changes before the event is public again."} Pictures cannot be changed here yet.</p>
            </div>
          </div>
          <EventForm values={values} onChange={setValues} onSubmit={submit} busy={busy} error={error} submitLabel="Save changes" busyLabel="Saving…" />
        </>
      )}
    </main>
  );
}

export default EventEdit;
