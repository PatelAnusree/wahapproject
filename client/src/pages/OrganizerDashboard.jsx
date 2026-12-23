import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import API_URL from "../config";
import { authHeaders } from "../context/AuthContext";
import { useAuth } from "../context/AuthContext";
import { FaPlus, FaMapMarkedAlt, FaTrash, FaEdit, FaCalendarAlt, FaClock, FaCheck, FaTimes } from "react-icons/fa";

const statusColors = {
  approved: { bg: "#d1fae5", color: "#065f46", label: "Approved" },
  pending:  { bg: "#fef3c7", color: "#92400e", label: "Pending Review" },
  rejected: { bg: "#fee2e2", color: "#991b1b", label: "Rejected" },
};

function OrganizerDashboard() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const { user, isLoggedIn, role, loading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading && (!isLoggedIn || (role !== "organizer" && role !== "admin"))) {
      navigate("/signin");
    }
  }, [authLoading, isLoggedIn, role, navigate]);

  const fetchEvents = async () => {
    try {
      const res = await axios.get(`${API_URL}/api/events/my/events`, {
        headers: authHeaders(),
      });
      setEvents(res.data);
    } catch (err) {
      console.error("Fetch organizer events error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isLoggedIn && (role === "organizer" || role === "admin")) {
      fetchEvents();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn, role]);

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this event? This cannot be undone.")) return;
    try {
      await axios.delete(`${API_URL}/api/events/${id}`, { headers: authHeaders() });
      setEvents((prev) => prev.filter((e) => e._id !== id));
    } catch (err) {
      console.error("Delete error:", err);
      alert("Could not delete event.");
    }
  };

  const getImageSource = (path) => {
    if (!path || path.includes("placeholder")) {
      return "https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&q=80&w=400";
    }
    if (path.startsWith("http")) return path;
    return `${API_URL}/${path.replace(/\\/g, "/")}`;
  };

  if (authLoading || loading) return <div style={{ padding: 40, textAlign: "center" }}>Loading dashboard...</div>;

  return (
    <div style={{ minHeight: "100vh", background: "#f8fafc", padding: "40px 20px" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 32 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: "#111827" }}>{role === "admin" ? "My Events" : "Organizer Dashboard"}</h1>
            <p style={{ margin: "6px 0 0", color: "#6b7280", fontSize: 14 }}>Welcome, {user?.name}. Manage your events below.</p>
          </div>
          <button
            onClick={() => navigate("/organizer/create")}
            style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 20px", background: "linear-gradient(135deg,#ff0844,#ff5e3a)", color: "#fff", border: "none", borderRadius: 8, fontWeight: 700, cursor: "pointer", fontSize: 14 }}
          >
            <FaPlus /> New Event
          </button>
        </div>

        {/* Events grid */}
        {events.length === 0 ? (
          <div style={{ textAlign: "center", padding: "80px 20px", background: "#fff", borderRadius: 16, boxShadow: "0 2px 12px rgba(0,0,0,0.06)" }}>
            <FaCalendarAlt size={48} color="#d1d5db" />
            <h2 style={{ marginTop: 16, color: "#374151" }}>No events yet</h2>
            <p style={{ color: "#6b7280" }}>Create your first event and submit it for admin approval.</p>
            <button onClick={() => navigate("/organizer/create")} style={{ marginTop: 16, padding: "10px 24px", background: "#ff0844", color: "#fff", border: "none", borderRadius: 8, fontWeight: 700, cursor: "pointer" }}>
              Create Event
            </button>
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 20 }}>
            {events.map((event) => {
              const st = statusColors[event.status] || statusColors.pending;
              return (
                <div key={event._id} style={{ background: "#fff", borderRadius: 14, boxShadow: "0 2px 12px rgba(0,0,0,0.07)", overflow: "hidden" }}>
                  <img
                    src={getImageSource(event.eventImage)}
                    alt={event.name}
                    style={{ width: "100%", height: 160, objectFit: "cover" }}
                    onError={(e) => { e.target.src = "https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&q=80&w=400"; }}
                  />
                  <div style={{ padding: 16 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                      <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#111827", flex: 1 }}>{event.name}</h3>
                      <span style={{ marginLeft: 8, padding: "3px 10px", borderRadius: 20, background: st.bg, color: st.color, fontSize: 11, fontWeight: 600, whiteSpace: "nowrap" }}>
                        {event.status === "pending" ? <><FaClock style={{ marginRight: 3 }} />Pending</> : event.status === "approved" ? <><FaCheck style={{ marginRight: 3 }} />Approved</> : <><FaTimes style={{ marginRight: 3 }} />Rejected</>}
                      </span>
                    </div>
                    <p style={{ margin: "0 0 12px", fontSize: 13, color: "#6b7280" }}>{event.city} · {event.type}</p>
                    {event.status === "rejected" && event.statusNote && (
                      <p style={{ margin: "0 0 10px", fontSize: 12, color: "#991b1b", background: "#fee2e2", padding: "6px 10px", borderRadius: 6 }}>
                        Note: {event.statusNote}
                      </p>
                    )}
                    <div style={{ display: "flex", gap: 8 }}>
                      <button onClick={() => navigate(`/organizer/map/${event._id}`)} style={btnStyle("#4f46e5")}>
                        <FaMapMarkedAlt /> Map
                      </button>
                      <button onClick={() => navigate(`/organizer/edit/${event._id}`)} style={btnStyle("#059669")}>
                        <FaEdit /> Edit
                      </button>
                      <button onClick={() => handleDelete(event._id)} style={btnStyle("#dc2626")}>
                        <FaTrash />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

const btnStyle = (bg) => ({
  flex: 1,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 5,
  padding: "7px 10px",
  background: bg,
  color: "#fff",
  border: "none",
  borderRadius: 6,
  cursor: "pointer",
  fontSize: 12,
  fontWeight: 600,
});

export default OrganizerDashboard;
