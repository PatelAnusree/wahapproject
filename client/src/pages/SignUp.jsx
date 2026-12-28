import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import API_URL from "../config";
import { useAuth } from "../context/AuthContext";
import AuthLayout from "../components/AuthLayout";

function SignUp() {
  const [formData, setFormData] = useState({ name: "", email: "", phone: "", password: "", confirmPassword: "" });
  const [otp, setOtp] = useState("");
  const [verificationStep, setVerificationStep] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const navigate = useNavigate();
  const { login } = useAuth();

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    if (error) setError("");
  };

  const handleSignUp = async (e) => {
    e.preventDefault();
    setError("");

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
      } else if (verificationStep && data.token) {
        login(data.token, data.user);
        const pendingMap = sessionStorage.getItem("pendingMapRedirect");
        sessionStorage.removeItem("pendingMapRedirect");
        navigate(pendingMap ? `/event/${pendingMap}` : "/");
      }
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  const field = (name, label, props) => (
    <label className="field">
      <span>{label}</span>
      <input className="input" name={name} value={formData[name]} onChange={handleChange} required {...props} />
    </label>
  );

  return (
    <AuthLayout
      title={verificationStep ? "Check your email" : "Create an account"}
      intro={verificationStep
        ? `Enter the 6-digit code sent to ${formData.email.trim()}. It can take a minute to arrive.`
        : <>Already have one? <Link to="/signin">Sign in</Link></>}
    >
      {error && <p className="notice is-error" role="alert">{error}</p>}
      <form className="stack" onSubmit={handleSignUp}>
        {verificationStep ? (
          <label className="field">
            <span>Code</span>
            <input className="input" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value)} required autoFocus />
          </label>
        ) : (
          <>
            {field("name", "Full name", { autoComplete: "name" })}
            {field("email", "Email", { type: "email", autoComplete: "email" })}
            {field("phone", "Phone number", { type: "tel", autoComplete: "tel" })}
            {field("password", "Password (6 characters or more)", { type: "password", autoComplete: "new-password", minLength: 6 })}
            {field("confirmPassword", "Repeat the password", { type: "password", autoComplete: "new-password" })}
          </>
        )}
        <button type="submit" className="btn is-primary is-wide" disabled={loading}>
          {verificationStep ? (loading ? "Checking the code…" : "Create account") : loading ? "Sending the code…" : "Send me a code"}
        </button>
        {verificationStep && (
          <button type="button" className="btn is-wide" onClick={() => { setVerificationStep(false); setError(""); setOtp(""); }}>Change my details</button>
        )}
      </form>
    </AuthLayout>
  );
}

export default SignUp;
