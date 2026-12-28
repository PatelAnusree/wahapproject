import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import axios from "axios";
import API_URL from "../config";
import { authHeaders, useAuth } from "../context/AuthContext";

/**
 * Shows an event's editing pages only to its own organizer, or to an admin.
 * The server enforces the same rule on every change; this explains it before any work is lost.
 */
function RequireEventManager({ children }) {
  const { id, eventId } = useParams();
  const { user, role } = useAuth();
  const target = id || eventId;
  const [access, setAccess] = useState("checking");

  useEffect(() => {
    if (role === "admin") {
      setAccess("allowed");
      return undefined;
    }
    let current = true;
    setAccess("checking");
    axios.get(`${API_URL}/api/events/${target}`, { headers: authHeaders() }).then(
      ({ data }) => current && setAccess(data.createdBy?._id === user?.id ? "allowed" : "denied"),
      (error) => current && setAccess(error.response?.status === 404 ? "denied" : "failed")
    );
    return () => {
      current = false;
    };
  }, [target, role, user?.id]);

  if (access === "allowed") return children;
  if (access === "checking") return <main className="loading" role="status">Loading event…</main>;
  return (
    <main className="page">
      <div className="empty" role="alert">
        <h1>{access === "denied" ? "This is not your event" : "Could not load the event"}</h1>
        <p>{access === "denied" ? "You can only change events that you created." : "Check your connection and try again."}</p>
        <Link className="btn is-primary" to="/organizer">Go to my events</Link>
      </div>
    </main>
  );
}

export default RequireEventManager;
