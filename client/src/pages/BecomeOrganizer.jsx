import { useState } from "react";
import { Link } from "react-router-dom";
import API_URL from "../config";
import { authHeaders } from "../context/AuthContext";
import { useAuth } from "../context/AuthContext";
import AuthLayout from "../components/AuthLayout";

function BecomeOrganizer() {
  const [formData, setFormData] = useState({
    organizationName: "",
    description: "",
    phone: "",
    website: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const { user, refreshUser } = useAuth();

  if (user?.role === "admin" || user?.role === "organizer" || user?.organizerStatus === "approved") {
    return (
      <AuthLayout title="You are an organizer" intro="Create events and draw their venue maps from your dashboard.">
        <div className="row"><Link className="btn is-primary" to="/organizer">Go to my events</Link></div>
      </AuthLayout>
    );
  }
  if (user?.organizerStatus === "pending") {
    return (
      <AuthLayout title="We have your application" intro="An admin is reviewing it. Once it is approved, your dashboard appears in the menu.">
        <div className="row"><Link className="btn is-primary" to="/events">Browse events</Link></div>
      </AuthLayout>
    );
  }

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    if (error) setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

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
        await refreshUser(); // The page then shows that the application is being reviewed.
      }
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Become an organizer" intro="Tell us who you are. An admin reviews every application before you can create events.">
      {user?.organizerStatus === "rejected" && <p className="notice is-error">Your last application was not approved. You can send a new one.</p>}
      {error && <p className="notice is-error" role="alert">{error}</p>}
      <form className="stack" onSubmit={handleSubmit}>
        <label className="field">
          <span>Organization</span>
          <input className="input" name="organizationName" value={formData.organizationName} onChange={handleChange} autoComplete="organization" required />
        </label>
        <label className="field">
          <span>What kind of events do you run?</span>
          <textarea className="input" name="description" value={formData.description} onChange={handleChange} rows={4} required />
        </label>
        <label className="field">
          <span>Contact phone (optional)</span>
          <input className="input" type="tel" name="phone" value={formData.phone} onChange={handleChange} autoComplete="tel" />
        </label>
        <label className="field">
          <span>Website (optional)</span>
          <input className="input" type="url" name="website" value={formData.website} onChange={handleChange} placeholder="https://" />
        </label>
        <button type="submit" className="btn is-primary is-wide" disabled={loading}>{loading ? "Sending…" : "Send application"}</button>
      </form>
    </AuthLayout>
  );
}

export default BecomeOrganizer;
