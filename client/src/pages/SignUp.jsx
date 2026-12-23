import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import API_URL from "../config";
import { useAuth } from "../context/AuthContext";
import "./Auth.css";

function SignUp() {
  const [formData, setFormData] = useState({ name: "", email: "", phone: "", password: "", confirmPassword: "" });
  const [otp, setOtp] = useState("");
  const [verificationStep, setVerificationStep] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const navigate = useNavigate();
  const { login } = useAuth();

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    if (error) setError("");
  };

  const handleSignUp = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMessage("");

    // Client-side validation
    if (!verificationStep) {
      if (!formData.name.trim()) return setError("Full name is required.");
      if (!formData.phone.trim()) return setError("Phone number is required.");
      if (formData.password.length < 6) return setError("Password must be at least 6 characters.");
      if (formData.password !== formData.confirmPassword) return setError("Passwords do not match.");
    }

    setLoading(true);
    try {
      const endpoint = verificationStep ? "/api/auth/signup/verify" : "/api/auth/signup";
      const payload = {
        name: formData.name.trim(),
        email: formData.email.toLowerCase().trim(),
        phone: formData.phone.trim(),
        password: formData.password,
      };
      if (verificationStep) payload.otp = otp;

      const response = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.message || "Signup failed.");
        setLoading(false);
        return;
      }

      if (!verificationStep && data.requiresVerification) {
        setVerificationStep(true);
        setSuccessMessage(data.message || "Verification code sent to your email.");
      } else if (verificationStep && data.token) {
        login(data.token, data.user);
        navigate("/");
      }
    } catch {
      setError("Error connecting to server. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-header">
          <Link to="/" style={{ textDecoration: "none" }}>
            <div className="auth-logo">WAHAP</div>
          </Link>
          <h2 className="auth-title">Create Account</h2>
          <p className="auth-subtitle">Join us to get real-time event updates</p>
        </div>

        <div className="auth-form">
          {error && (
            <div className="auth-error-banner">{error}</div>
          )}
          {successMessage && (
            <div className="auth-success-banner">{successMessage}</div>
          )}

          <form onSubmit={handleSignUp}>
            {!verificationStep ? (
              <>
                <div className="auth-input-group">
                  <label>Full Name</label>
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="Your full name"
                    required
                  />
                </div>
                <div className="auth-input-group">
                  <label>Email Address</label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="you@example.com"
                    required
                  />
                </div>
                <div className="auth-input-group">
                  <label>Phone Number</label>
                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="+91 9876543210"
                    required
                  />
                </div>
                <div className="auth-input-group">
                  <label>Password</label>
                  <input
                    type="password"
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="At least 6 characters"
                    required
                  />
                </div>
                <div className="auth-input-group">
                  <label>Confirm Password</label>
                  <input
                    type="password"
                    name="confirmPassword"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    placeholder="Repeat your password"
                    required
                  />
                </div>
              </>
            ) : (
              <div className="auth-input-group">
                <label>Verification Code</label>
                <input
                  type="text"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="Enter the 6-digit code from your email"
                  required
                  autoFocus
                />
              </div>
            )}

            <button type="submit" className="auth-button" disabled={loading}>
              {loading
                ? verificationStep ? "Verifying..." : "Sending Code..."
                : verificationStep ? "Verify & Create Account" : "Sign Up"}
            </button>

            {verificationStep && (
              <button
                type="button"
                className="auth-button"
                style={{ marginTop: 8, background: "transparent", color: "#6366f1", border: "1px solid #6366f1" }}
                onClick={() => { setVerificationStep(false); setSuccessMessage(""); setOtp(""); }}
              >
                ← Back to sign up
              </button>
            )}
          </form>
        </div>

        <div className="auth-footer">
          Already have an account? <Link to="/signin">Sign In here</Link>
        </div>
      </div>
    </div>
  );
}

export default SignUp;
