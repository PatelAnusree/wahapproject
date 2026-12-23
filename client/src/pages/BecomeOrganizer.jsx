import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import API_URL from "../config";
import { authHeaders } from "../context/AuthContext";
import { useAuth } from "../context/AuthContext";
import "./Auth.css";

function BecomeOrganizer() {
  const [formData, setFormData] = useState({
    organizationName: "",
    description: "",
    phone: "",
    website: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();

  // If user already has a pending/approved/rejected status — show status
  if (user?.organizerStatus === "pending") {
    return (
      <div className="auth-container">
        <div className="auth-card">
          <div className="auth-header">
            <Link to="/" style={{ textDecoration: "none" }}><div className="auth-logo">WAHAP</div></Link>
            <h2 className="auth-title">Application Under Review</h2>
            <p className="auth-subtitle">Your organizer application has been submitted and is awaiting admin approval. We'll notify you once reviewed.</p>
          </div>
          <div className="auth-footer">
            <Link to="/">← Back to Home</Link>
          </div>
        </div>
      </div>
    );
  }

  if (user?.organizerStatus === "approved" || user?.role === "organizer") {
    return (
      <div className="auth-container">
        <div className="auth-card">
          <div className="auth-header">
            <Link to="/" style={{ textDecoration: "none" }}><div className="auth-logo">WAHAP</div></Link>
            <h2 className="auth-title">You're an Organizer!</h2>
            <p className="auth-subtitle">Your organizer account is active. Head to your dashboard to create events.</p>
          </div>
          <div className="auth-form">
            <button className="auth-button" onClick={() => navigate("/organizer")}>Go to Dashboard</button>
          </div>
        </div>
      </div>
    );
  }

  if (user?.organizerStatus === "rejected") {
    return (
      <div className="auth-container">
        <div className="auth-card">
          <div className="auth-header">
            <Link to="/" style={{ textDecoration: "none" }}><div className="auth-logo">WAHAP</div></Link>
            <h2 className="auth-title">Application Rejected</h2>
            <p className="auth-subtitle">Your previous organizer application was not approved. You may submit a new application below.</p>
          </div>
        </div>
      </div>
    );
  }

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    if (error) setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!formData.organizationName.trim() || !formData.description.trim()) {
      return setError("Organization name and description are required.");
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/organizer/apply`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify(formData),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.message || "Submission failed.");
      } else {
        setSuccess("Application submitted! The admin will review it shortly.");
        await refreshUser();
        setTimeout(() => navigate("/"), 2500);
      }
    } catch {
      setError("Error connecting to server. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card" style={{ maxWidth: 520 }}>
        <div className="auth-header">
          <Link to="/" style={{ textDecoration: "none" }}><div className="auth-logo">WAHAP</div></Link>
          <h2 className="auth-title">Become an Organizer</h2>
          <p className="auth-subtitle">Tell us about your organization. Admin will review and approve your request.</p>
        </div>

        <div className="auth-form">
          {error && <div className="auth-error-banner">{error}</div>}
          {success && <div className="auth-success-banner">{success}</div>}

          <form onSubmit={handleSubmit}>
            <div className="auth-input-group">
              <label>Organization Name *</label>
              <input
                type="text"
                name="organizationName"
                value={formData.organizationName}
                onChange={handleChange}
                placeholder="e.g. Stellar Events Pvt. Ltd."
                required
              />
            </div>
            <div className="auth-input-group">
              <label>Description *</label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleChange}
                placeholder="Tell us about your organization and the types of events you plan to organize..."
                rows={4}
                style={{ width: "100%", padding: "10px 14px", borderRadius: 8, border: "1.5px solid #e5e7eb", fontSize: 14, resize: "vertical", boxSizing: "border-box" }}
                required
              />
            </div>
            <div className="auth-input-group">
              <label>Contact Phone</label>
              <input
                type="tel"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                placeholder="+91 9876543210 (optional)"
              />
            </div>
            <div className="auth-input-group">
              <label>Website</label>
              <input
                type="url"
                name="website"
                value={formData.website}
                onChange={handleChange}
                placeholder="https://yourorganization.com (optional)"
              />
            </div>
            <button type="submit" className="auth-button" disabled={loading}>
              {loading ? "Submitting..." : "Submit Application"}
            </button>
          </form>
        </div>

        <div className="auth-footer">
          <Link to="/">← Back to Home</Link>
        </div>
      </div>
    </div>
  );
}

export default BecomeOrganizer;
