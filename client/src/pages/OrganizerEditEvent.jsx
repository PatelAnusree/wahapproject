import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";
import API_URL from "../config";
import { authHeaders } from "../context/AuthContext";
import { useAuth } from "../context/AuthContext";
import { EVENT_TYPES } from "../constants/eventTypes";
import { FaArrowLeft, FaSave, FaMapMarkerAlt, FaGlobe } from "react-icons/fa";
import "./AdminCreateEvent.css";

function OrganizerEditEvent() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isLoggedIn, role, loading: authLoading } = useAuth();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [eventData, setEventData] = useState({
    name: "", type: "", city: "", address: "", date: "", endDate: "",
    duration: "", ageLimit: "", language: "", ticketType: "", aboutEvent: "",
  });

  useEffect(() => {
    if (!authLoading && (!isLoggedIn || (role !== "organizer" && role !== "admin"))) {
      navigate("/signin");
    }
  }, [authLoading, isLoggedIn, role, navigate]);

  useEffect(() => {
    const fetchEvent = async () => {
      try {
        const res = await axios.get(`${API_URL}/api/events/${id}`, { headers: authHeaders() });
        const data = res.data;
        if (data.date) data.date = data.date.split("T")[0];
        if (data.endDate) data.endDate = data.endDate.split("T")[0];
        setEventData(data);
      } catch {
        alert("Failed to load event.");
        navigate(role === "admin" ? "/admin" : "/organizer");
      } finally {
        setLoading(false);
      }
    };
    fetchEvent();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const handleChange = (e) => {
    setEventData({ ...eventData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      await axios.put(`${API_URL}/api/events/${id}`, eventData, {
        headers: { ...authHeaders() },
      });
      alert("Event updated. It will be reviewed before going live again.");
      navigate(role === "admin" ? "/admin" : "/organizer");
    } catch (err) {
      setError(err.response?.data?.message || "Update failed.");
    } finally {
      setSaving(false);
    }
  };

  if (authLoading || loading) return <div style={{ padding: 40, textAlign: "center" }}>Loading...</div>;

  return (
    <div className="admin-create-page">
      <div className="admin-create-container">
        <header className="create-header">
          <button onClick={() => navigate(role === "admin" ? "/admin" : "/organizer")} className="back-btn-round">
            <FaArrowLeft />
          </button>
          <div className="title-group">
            <h1>Edit Event</h1>
            <p>Changes require admin re-approval before going live.</p>
          </div>
        </header>

        {error && (
          <div style={{ background: "#fee", color: "#c33", padding: "12px 16px", borderRadius: 8, marginBottom: 20, fontSize: 14 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="premium-form">
          <section className="form-grid">
            <div className="form-group full-width">
              <label>Event Name</label>
              <input name="name" value={eventData.name} onChange={handleChange} required className="p-input" />
            </div>
            <div className="form-group">
              <label>Event Type</label>
              <select name="type" value={eventData.type} onChange={handleChange} required className="p-input">
                <option value="">Select Category</option>
                {EVENT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>City</label>
              <input name="city" value={eventData.city} onChange={handleChange} required className="p-input" />
            </div>
            <div className="form-group full-width">
              <label><FaMapMarkerAlt /> Venue Address</label>
              <input name="address" value={eventData.address} onChange={handleChange} className="p-input" />
            </div>
            <div className="form-group">
              <label>Start Date</label>
              <input type="date" name="date" value={eventData.date} onChange={handleChange} className="p-input" />
            </div>
            <div className="form-group">
              <label>End Date</label>
              <input type="date" name="endDate" value={eventData.endDate} onChange={handleChange} className="p-input" />
            </div>
            <div className="form-group">
              <label>Duration</label>
              <input name="duration" value={eventData.duration || ""} onChange={handleChange} placeholder="e.g. 2 Days" className="p-input" />
            </div>
            <div className="form-group">
              <label>Entry</label>
              <select name="ticketType" value={eventData.ticketType || "Free"} onChange={handleChange} className="p-input">
                <option value="Free">Free Entry</option>
                <option value="Paid">Paid Ticket</option>
              </select>
            </div>
            <div className="form-group">
              <label>Age Limit</label>
              <input name="ageLimit" value={eventData.ageLimit} onChange={handleChange} className="p-input" />
            </div>
            <div className="form-group">
              <label><FaGlobe /> Language</label>
              <input name="language" value={eventData.language} onChange={handleChange} className="p-input" />
            </div>
            <div className="form-group full-width">
              <label>About the Event</label>
              <textarea name="aboutEvent" value={eventData.aboutEvent} onChange={handleChange} rows={5} className="p-input" />
            </div>
          </section>
          <div className="form-footer">
            <button type="submit" disabled={saving} className="p-submit-btn">
              <FaSave /> {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default OrganizerEditEvent;
