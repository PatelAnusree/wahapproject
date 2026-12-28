import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import API_URL from "../config";
import AuthLayout from "../components/AuthLayout";
import { useAuth } from "../context/AuthContext";

const HOME_FOR = { admin: "/admin", organizer: "/organizer" };

function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const { login } = useAuth();

  const handleSignIn = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/auth/signin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.toLowerCase().trim(), password }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.message || "You could not be signed in. Please try again.");
        setLoading(false);
        return;
      }
      login(data.token, data.user);

      const pendingMap = sessionStorage.getItem("pendingMapRedirect");
      if (pendingMap) {
        sessionStorage.removeItem("pendingMapRedirect");
        navigate(`/event/${pendingMap}`);
        return;
      }
      navigate(HOME_FOR[data.user.role] || "/");
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Sign in" intro={<>New here? <Link to="/signup">Create an account</Link></>}>
      {error && <p className="notice is-error" role="alert">{error}</p>}
      <form className="stack" onSubmit={handleSignIn}>
        <label className="field">
          <span>Email</span>
          <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="field">
          <span>Password</span>
          <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        <button type="submit" className="btn is-primary is-wide" disabled={loading}>{loading ? "Signing in…" : "Sign in"}</button>
      </form>
    </AuthLayout>
  );
}

export default SignIn;
