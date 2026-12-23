import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import API_URL from "../config";
import { useAuth } from "../context/AuthContext";
import "./Auth.css";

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
        setError(data.message || "Sign in failed.");
        setLoading(false);
        return;
      }

      // Store JWT and user via AuthContext
      login(data.token, data.user);

      // Role-based redirect
      const pendingMap = sessionStorage.getItem("pendingMapRedirect");
      if (pendingMap) {
        sessionStorage.removeItem("pendingMapRedirect");
        navigate(`/event/${pendingMap}`);
        return;
      }

      switch (data.user.role) {
        case "admin":
          navigate("/admin");
          break;
        case "organizer":
          navigate("/organizer");
          break;
        default:
          navigate("/");
      }
    } catch {
      setError("Error connecting to server. Please try again.");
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
          <h2 className="auth-title">Welcome Back</h2>
          <p className="auth-subtitle">Sign in to continue exploring events</p>
        </div>

        <div className="auth-form">
          {error && <div className="auth-error-banner">{error}</div>}

          <form onSubmit={handleSignIn}>
            <div className="auth-input-group">
              <label>Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
              />
            </div>
            <div className="auth-input-group">
              <label>Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
              />
            </div>
            <button type="submit" className="auth-button" disabled={loading}>
              {loading ? "Signing In..." : "Sign In"}
            </button>
          </form>
        </div>

        <div className="auth-footer">
          Don't have an account? <Link to="/signup">Sign Up here</Link>
        </div>
      </div>
    </div>
  );
}

export default SignIn;
