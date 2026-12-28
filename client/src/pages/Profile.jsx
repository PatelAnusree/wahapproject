import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import API_URL from "../config";
import { authHeaders } from "../context/AuthContext";
import { useAuth } from "../context/AuthContext";
import { ALL_CITIES, CITIES, setCity } from "../constants/cities";

const ROLE_LABELS = { user: "Attendee", organizer: "Organizer", admin: "Admin" };

function Profile() {
  const { user, refreshUser, isLoggedIn, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({ name: "", phone: "", city: "", profileImage: "" });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });

  useEffect(() => {
    if (!authLoading && !isLoggedIn) navigate("/signin");
  }, [authLoading, isLoggedIn, navigate]);

  useEffect(() => {
    if (user) {
      setFormData({
        name: user.name || "",
        phone: user.phone || "",
        city: user.city || ALL_CITIES,
        profileImage: user.profileImage || "",
      });
    }
  }, [user]);

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage({ type: "", text: "" });
    try {
      const res = await fetch(`${API_URL}/api/auth/profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "error", text: data.message || "Update failed." });
      } else {
        setMessage({ type: "success", text: "Your changes are saved." });
        await refreshUser();
        setCity(formData.city);
      }
    } catch {
      setMessage({ type: "error", text: "Could not reach the server. Check your connection and try again." });
    } finally {
      setSaving(false);
    }
  };

  if (authLoading) return <main className="loading" role="status">Loading…</main>;
  if (!user) return null;
  const cities = [...new Set([...CITIES, formData.city])].filter((city) => city && city !== ALL_CITIES);

  return (
    <main className="page is-narrow">
      <div className="page-head">
        <div>
          <h1>{user.name}</h1>
          <p>{user.email}</p>
        </div>
        <span className={`badge is-${user.role}`}>{ROLE_LABELS[user.role] || "Attendee"}</span>
      </div>

      <form className="stack" onSubmit={handleSave}>
        {message.text && <p className={`notice is-${message.type}`} role={message.type === "error" ? "alert" : "status"}>{message.text}</p>}
        <label className="field">
          <span>Full name</span>
          <input className="input" name="name" value={formData.name} onChange={handleChange} autoComplete="name" required />
        </label>
        <label className="field">
          <span>Phone number</span>
          <input className="input" type="tel" name="phone" value={formData.phone} onChange={handleChange} autoComplete="tel" />
        </label>
        <label className="field">
          <span>City</span>
          <select className="input" name="city" value={formData.city} onChange={handleChange}>
            <option value={ALL_CITIES}>All cities</option>
            {cities.map((city) => <option key={city} value={city}>{city}</option>)}
          </select>
          <small>You see events here first.</small>
        </label>
        <label className="field">
          <span>Link to a profile picture (optional)</span>
          <input className="input" name="profileImage" value={formData.profileImage} onChange={handleChange} placeholder="https://" />
        </label>
        <div className="row"><button type="submit" className="btn is-primary" disabled={saving}>{saving ? "Saving…" : "Save changes"}</button></div>
      </form>

      {user.role === "user" && (
        <section style={{ marginTop: 56 }}>
          <h2>Run your own events</h2>
          <p style={{ margin: "8px 0 16px" }}>
            {user.organizerStatus === "pending" ? "Your organizer application is being reviewed." : "Organizers can publish events and draw their venue maps."}
          </p>
          {user.organizerStatus !== "pending" && <Link className="btn" to="/become-organizer">Become an organizer</Link>}
        </section>
      )}
    </main>
  );
}

export default Profile;
