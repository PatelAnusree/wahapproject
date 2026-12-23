import { useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import API_URL from "../config";
import { authHeaders } from "../context/AuthContext";
import { useAuth } from "../context/AuthContext";
import { EVENT_TYPES } from "../constants/eventTypes";
import { FaArrowLeft, FaRocket, FaImage, FaMapMarkerAlt, FaGlobe } from "react-icons/fa";
import "./AdminCreateEvent.css";

function OrganizerCreateEvent() {
  const navigate = useNavigate();
  const { isLoggedIn, role, loading: authLoading } = useAuth();

  const [formData, setFormData] = useState({
    name: "",
    type: "",
    city: "",
    address: "",
    duration: "",
    date: "",
    endDate: "",
    ticketType: "Free",
    ageLimit: "",
    language: "",
    aboutEvent: "",
  });

  const [eventImage, setEventImage] = useState(null);
  const [bannerImage, setBannerImage] = useState(null);
  const [layoutImage, setLayoutImage] = useState(null);
  const [eventImageUrl, setEventImageUrl] = useState("");
  const [bannerImageUrl, setBannerImageUrl] = useState("");
  const [layoutImageUrl, setLayoutImageUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  if (!authLoading && (!isLoggedIn || (role !== "organizer" && role !== "admin"))) {
    navigate("/signin");
    return null;
  }

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    const data = new FormData();
    Object.keys(formData).forEach((key) => data.append(key, formData[key]));

    if (eventImageUrl) data.append("eventImageUrl", eventImageUrl);
    else if (eventImage) data.append("eventImage", eventImage);

    if (layoutImageUrl) data.append("layoutImageUrl", layoutImageUrl);
    else if (layoutImage) data.append("layoutImage", layoutImage);

    if (bannerImageUrl) data.append("bannerImageUrl", bannerImageUrl);
    else if (bannerImage) data.append("bannerImage", bannerImage);

    try {
      const res = await axios.post(`${API_URL}/api/events/create`, data, {
        headers: { "Content-Type": "multipart/form-data", ...authHeaders() },
      });

      const eventId = res.data.event._id;

      if (role === "admin") {
        navigate(`/admin/map/${eventId}`);
      } else {
        navigate(`/organizer/map/${eventId}`);
      }
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.message || "Error creating event.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-create-page">
      <div className="admin-create-container">
        <button onClick={() => navigate(role === "admin" ? "/admin" : "/organizer")} className="back-btn">
          <FaArrowLeft /> Dashboard
        </button>

        <div className="form-header">
          <FaRocket className="header-icon" />
          <h1>Create New Event</h1>
          <p>Fill in the details. Your event will be reviewed by admin before going live.</p>
        </div>

        {error && (
          <div style={{ background: "#fee", color: "#c33", padding: "12px 16px", borderRadius: 8, marginBottom: 20, fontSize: 14 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="premium-form">
          <div className="form-grid">
            <div className="form-section">
              <h3><FaGlobe /> Core Identity</h3>
              <input name="name" value={formData.name} placeholder="Event Name *" onChange={handleChange} required className="p-input" />
              <div className="row">
                <select name="type" value={formData.type} onChange={handleChange} className="p-input" required>
                  <option value="">Select Category *</option>
                  {EVENT_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
                <select name="ticketType" value={formData.ticketType} onChange={handleChange} className="p-input">
                  <option value="Free">Free Entry</option>
                  <option value="Paid">Paid Ticket</option>
                </select>
              </div>
              <textarea name="aboutEvent" value={formData.aboutEvent} placeholder="Describe the event..." onChange={handleChange} rows={4} className="p-input" />
            </div>

            <div className="form-section">
              <h3><FaMapMarkerAlt /> Venue & Logistics</h3>
              <div className="row">
                <input name="city" value={formData.city} placeholder="City *" onChange={handleChange} required className="p-input" />
                <input name="duration" value={formData.duration} placeholder="Duration" onChange={handleChange} className="p-input" />
              </div>
              <input name="address" value={formData.address} placeholder="Venue Address" onChange={handleChange} className="p-input" />
              <div className="row">
                <input type="date" name="date" value={formData.date} onChange={handleChange} className="p-input" title="Start Date" />
                <input type="date" name="endDate" value={formData.endDate} onChange={handleChange} className="p-input" title="End Date" />
              </div>
              <div className="row">
                <input name="ageLimit" value={formData.ageLimit} placeholder="Age Limit" onChange={handleChange} className="p-input" />
                <input name="language" value={formData.language} placeholder="Language" onChange={handleChange} className="p-input" />
              </div>
            </div>

            <div className="form-section full-width">
              <h3><FaImage /> Visual Assets</h3>
              <div className="upload-grid">
                <div className="upload-box">
                  <span className="label">Event Card Image</span>
                  <input type="file" onChange={(e) => setEventImage(e.target.files[0])} />
                  <input type="text" value={eventImageUrl} onChange={(e) => setEventImageUrl(e.target.value)} placeholder="Or paste image URL" style={{ marginTop: 8, padding: 8, borderRadius: 4, border: "1px solid #ddd", width: "100%", boxSizing: "border-box" }} />
                </div>
                <div className="upload-box">
                  <span className="label">Banner Image</span>
                  <input type="file" onChange={(e) => setBannerImage(e.target.files[0])} />
                  <input type="text" value={bannerImageUrl} onChange={(e) => setBannerImageUrl(e.target.value)} placeholder="Or paste image URL" style={{ marginTop: 8, padding: 8, borderRadius: 4, border: "1px solid #ddd", width: "100%", boxSizing: "border-box" }} />
                </div>
                <div className="upload-box layout">
                  <span className="label">Venue Layout/Map</span>
                  <input type="file" onChange={(e) => setLayoutImage(e.target.files[0])} />
                  <input type="text" value={layoutImageUrl} onChange={(e) => setLayoutImageUrl(e.target.value)} placeholder="Or paste image URL" style={{ marginTop: 8, padding: 8, borderRadius: 4, border: "1px solid #ddd", width: "100%", boxSizing: "border-box" }} />
                </div>
              </div>
            </div>
          </div>

          <button type="submit" disabled={loading} className="p-submit-btn">
            {loading ? "Submitting..." : "Submit Event for Review"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default OrganizerCreateEvent;
