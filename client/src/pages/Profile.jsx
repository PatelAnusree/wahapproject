import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import API_URL from "../config";
import { authHeaders } from "../context/AuthContext";
import { useAuth } from "../context/AuthContext";

const CITIES = ["All", "Hyderabad", "Mumbai", "Delhi", "Bangalore", "Pune", "Chennai", "Kolkata"];

function Profile() {
  const { user, refreshUser, isLoggedIn, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({ name: "", phone: "", city: "", profileImage: "" });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });
  const [showCityModal, setShowCityModal] = useState(false);

  useEffect(() => {
    if (!authLoading && !isLoggedIn) navigate("/signin");
  }, [authLoading, isLoggedIn, navigate]);

  useEffect(() => {
    if (user) {
      setFormData({
        name: user.name || "",
        phone: user.phone || "",
        city: user.city || "",
        profileImage: user.profileImage || "",
      });
      // Prompt city selection if city is not set
      if (!user.city) setShowCityModal(true);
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
        setMessage({ type: "success", text: "Profile updated." });
        await refreshUser();
        if (formData.city) {
          localStorage.setItem("wahap_selected_city", formData.city);
          setShowCityModal(false);
        }
      }
    } catch {
      setMessage({ type: "error", text: "Error connecting to server." });
    } finally {
      setSaving(false);
    }
  };

  if (authLoading) return <div style={{ padding: 40, textAlign: "center" }}>Loading...</div>;
  if (!user) return null;

  const roleBadgeColor = {
    admin: "#ef4444",
    organizer: "#8b5cf6",
    user: "#3b82f6",
  }[user.role] || "#6b7280";

  return (
    <div style={{ minHeight: "100vh", background: "#f8fafc", padding: "40px 20px" }}>
      <div style={{ maxWidth: 540, margin: "0 auto", background: "#fff", borderRadius: 16, padding: "36px 32px", boxShadow: "0 4px 24px rgba(0,0,0,0.07)" }}>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 28 }}>
          <div style={{ width: 60, height: 60, borderRadius: "50%", background: "#f3f4f6", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, fontWeight: 700, color: "#374151" }}>
            {user.name?.[0]?.toUpperCase() || "U"}
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: "#111827" }}>{user.name}</h2>
            <span style={{ display: "inline-block", marginTop: 4, padding: "2px 10px", borderRadius: 20, background: roleBadgeColor, color: "#fff", fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: 1 }}>
              {user.role}
            </span>
          </div>
        </div>

        {message.text && (
          <div style={{ padding: "10px 14px", borderRadius: 8, marginBottom: 20, fontSize: 14, background: message.type === "error" ? "#fff0f0" : "#eefaf1", color: message.type === "error" ? "#c0392b" : "#1f7a3f", border: `1px solid ${message.type === "error" ? "#f5c6cb" : "#c8e6d0"}` }}>
            {message.text}
          </div>
        )}

        <form onSubmit={handleSave}>
          <div style={{ marginBottom: 18 }}>
            <label style={{ display: "block", fontWeight: 600, marginBottom: 6, fontSize: 14, color: "#374151" }}>Full Name</label>
            <input name="name" value={formData.name} onChange={handleChange} required style={inputStyle} />
          </div>
          <div style={{ marginBottom: 18 }}>
            <label style={{ display: "block", fontWeight: 600, marginBottom: 6, fontSize: 14, color: "#374151" }}>Email</label>
            <input value={user.email} disabled style={{ ...inputStyle, background: "#f9fafb", color: "#9ca3af", cursor: "not-allowed" }} />
          </div>
          <div style={{ marginBottom: 18 }}>
            <label style={{ display: "block", fontWeight: 600, marginBottom: 6, fontSize: 14, color: "#374151" }}>Phone Number</label>
            <input name="phone" value={formData.phone} onChange={handleChange} style={inputStyle} placeholder="+91 9876543210" />
          </div>
          <div style={{ marginBottom: 18 }}>
            <label style={{ display: "block", fontWeight: 600, marginBottom: 6, fontSize: 14, color: "#374151" }}>City</label>
            <select name="city" value={formData.city} onChange={handleChange} style={inputStyle}>
              <option value="">Select your city</option>
              {CITIES.filter(c => c !== "All").map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div style={{ marginBottom: 24 }}>
            <label style={{ display: "block", fontWeight: 600, marginBottom: 6, fontSize: 14, color: "#374151" }}>Profile Image URL</label>
            <input name="profileImage" value={formData.profileImage} onChange={handleChange} style={inputStyle} placeholder="https://..." />
          </div>

          {/* Organizer status info */}
          {user.organizerStatus !== "none" && user.role !== "organizer" && (
            <div style={{ marginBottom: 20, padding: "10px 14px", borderRadius: 8, background: "#f0f9ff", border: "1px solid #bae6fd", fontSize: 13, color: "#0369a1" }}>
              Organizer application: <strong>{user.organizerStatus}</strong>
            </div>
          )}

          <button type="submit" disabled={saving} style={{ width: "100%", padding: "12px", background: "linear-gradient(135deg,#ff0844,#ff5e3a)", color: "#fff", border: "none", borderRadius: 8, fontWeight: 700, fontSize: 15, cursor: saving ? "not-allowed" : "pointer", opacity: saving ? 0.7 : 1 }}>
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </form>

        {user.role === "user" && user.organizerStatus === "none" && (
          <div style={{ marginTop: 20, textAlign: "center" }}>
            <button onClick={() => navigate("/become-organizer")} style={{ background: "none", border: "1px solid #8b5cf6", color: "#8b5cf6", borderRadius: 8, padding: "8px 20px", cursor: "pointer", fontWeight: 600, fontSize: 14 }}>
              Apply to Become an Organizer
            </button>
          </div>
        )}
      </div>

      {/* City selection modal (shown when city is not set) */}
      {showCityModal && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999 }}>
          <div style={{ background: "#fff", borderRadius: 16, padding: 32, width: "90%", maxWidth: 380, textAlign: "center" }}>
            <h3 style={{ margin: "0 0 8px", fontSize: 18, fontWeight: 700 }}>Select Your City</h3>
            <p style={{ margin: "0 0 20px", color: "#6b7280", fontSize: 14 }}>Choose your city to see nearby events.</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {CITIES.filter(c => c !== "All").map(c => (
                <button key={c} onClick={async () => {
                  setFormData(prev => ({ ...prev, city: c }));
                  setShowCityModal(false);
                  try {
                    await fetch(`${API_URL}/api/auth/profile`, {
                      method: "PUT",
                      headers: { "Content-Type": "application/json", ...authHeaders() },
                      body: JSON.stringify({ city: c }),
                    });
                    localStorage.setItem("wahap_selected_city", c);
                    await refreshUser();
                  } catch { /* ignore */ }
                }}
                  style={{ padding: "10px", borderRadius: 8, border: "1.5px solid #e5e7eb", background: "#f9fafb", cursor: "pointer", fontWeight: 500, fontSize: 15 }}>
                  {c}
                </button>
              ))}
            </div>
            <button onClick={() => setShowCityModal(false)} style={{ marginTop: 16, background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 13 }}>
              Skip for now
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const inputStyle = {
  width: "100%",
  padding: "10px 14px",
  border: "1.5px solid #e5e7eb",
  borderRadius: 8,
  fontSize: 14,
  outline: "none",
  boxSizing: "border-box",
};

export default Profile;
