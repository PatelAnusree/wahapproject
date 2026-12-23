import React, { useEffect, useState, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import API_URL from "../config";
import { authHeaders } from "../context/AuthContext";
import { useAuth } from "../context/AuthContext";
import {
  FaPlus, FaMapMarkedAlt, FaTrash, FaEdit, FaCalendarAlt,
  FaCheck, FaTimes, FaUsers, FaClipboardList,
} from "react-icons/fa";
import "./AdminDashboard.css";

// ─── small helper so one failing request never blocks the others ──────────────
const safeFetch = async (url, options = {}) => {
  try {
    const res = await fetch(url, {
      ...options,
      headers: { "Content-Type": "application/json", ...authHeaders(), ...(options.headers || {}) },
    });
    if (!res.ok) {
      const text = await res.text();
      console.warn(`[Admin] ${url} → ${res.status}`, text);
      return null;
    }
    return await res.json();
  } catch (err) {
    console.error(`[Admin] network error for ${url}:`, err);
    return null;
  }
};

// ─── image helper ─────────────────────────────────────────────────────────────
const getImageSource = (path) => {
  if (!path || path.includes("placeholder"))
    return "https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&q=80&w=400";
  if (path.startsWith("http")) return path;
  return `${API_URL}/${path.replace(/\\/g, "/")}`;
};

// ─── status badge ─────────────────────────────────────────────────────────────
const StatusBadge = ({ status }) => {
  const map = {
    approved: { bg: "#d1fae5", color: "#065f46" },
    pending:  { bg: "#fef3c7", color: "#92400e" },
    rejected: { bg: "#fee2e2", color: "#991b1b" },
  };
  const s = map[status] || map.pending;
  return (
    <span style={{ padding: "2px 10px", borderRadius: 20, background: s.bg, color: s.color, fontSize: 11, fontWeight: 600 }}>
      {status || "unknown"}
    </span>
  );
};

// ─── component ────────────────────────────────────────────────────────────────
const AdminDashboard = () => {
  const [events, setEvents]                     = useState([]);
  const [pendingEvents, setPendingEvents]       = useState([]);
  const [organizerRequests, setOrganizerRequests] = useState([]);
  const [allUsers, setAllUsers]                 = useState([]);
  const [searchParams]                          = useSearchParams();
  const [tab, setTab]                           = useState(() => searchParams.get("tab") || "events");
  const [loading, setLoading]                   = useState(true);
  const [fetchError, setFetchError]             = useState("");

  const navigate = useNavigate();
  const { isLoggedIn, role, loading: authLoading } = useAuth();

  // ── Sync tab when query params change ─────────────────────────────────────
  useEffect(() => {
    const queryTab = searchParams.get("tab");
    if (queryTab) {
      setTab(queryTab);
    }
  }, [searchParams]);

  // ── Guard: redirect if not admin ──────────────────────────────────────────
  useEffect(() => {
    if (!authLoading && (!isLoggedIn || role !== "admin")) {
      navigate("/signin");
    }
  }, [authLoading, isLoggedIn, role, navigate]);

  // ── Fetch all dashboard data independently ────────────────────────────────
  const fetchAll = useCallback(async () => {
    setLoading(true);
    setFetchError("");

    const base = API_URL;

    // Run all four requests independently — one failure won't block the rest
    const [evData, pendData, orgData, usersData] = await Promise.all([
      safeFetch(`${base}/api/events?all=true`),
      safeFetch(`${base}/api/events/admin/pending`),
      safeFetch(`${base}/api/organizer/requests`),
      safeFetch(`${base}/api/auth/users`),
    ]);

    if (evData === null) {
      setFetchError("Could not load events. Check server logs.");
    }

    setEvents(Array.isArray(evData) ? evData : []);
    setPendingEvents(Array.isArray(pendData) ? pendData : []);
    setOrganizerRequests(Array.isArray(orgData?.requests) ? orgData.requests : Array.isArray(orgData) ? orgData : []);
    setAllUsers(Array.isArray(usersData?.users) ? usersData.users : Array.isArray(usersData) ? usersData : []);

    setLoading(false);
  }, []);

  useEffect(() => {
    if (isLoggedIn && role === "admin") {
      fetchAll();
    }
  }, [isLoggedIn, role, fetchAll]);

  // ── Action handlers ────────────────────────────────────────────────────────
  const handleDeleteEvent = async (id) => {
    if (!window.confirm("Delete this event permanently?")) return;
    const res = await safeFetch(`${API_URL}/api/events/${id}`, { method: "DELETE" });
    if (res !== null) {
      setEvents((prev) => prev.filter((e) => e._id !== id));
      setPendingEvents((prev) => prev.filter((e) => e._id !== id));
    } else {
      alert("Could not delete event.");
    }
  };

  const handleApproveEvent = async (id) => {
    const res = await safeFetch(`${API_URL}/api/events/${id}/approve`, { method: "PUT" });
    if (res !== null) fetchAll();
    else alert("Could not approve event.");
  };

  const handleRejectEvent = async (id) => {
    const note = window.prompt("Rejection reason (optional):");
    if (note === null) return;
    const res = await safeFetch(`${API_URL}/api/events/${id}/reject`, {
      method: "PUT",
      body: JSON.stringify({ note }),
    });
    if (res !== null) fetchAll();
    else alert("Could not reject event.");
  };

  const handleApproveOrganizer = async (userId) => {
    const res = await safeFetch(`${API_URL}/api/organizer/requests/${userId}/approve`, { method: "PUT" });
    if (res !== null) fetchAll();
    else alert("Could not approve organizer.");
  };

  const handleRejectOrganizer = async (userId) => {
    const note = window.prompt("Rejection reason (optional):");
    if (note === null) return;
    const res = await safeFetch(`${API_URL}/api/organizer/requests/${userId}/reject`, {
      method: "PUT",
      body: JSON.stringify({ note }),
    });
    if (res !== null) fetchAll();
    else alert("Could not reject application.");
  };

  // ── Loading / error states ─────────────────────────────────────────────────
  if (authLoading) return <div className="admin-loading">Checking authentication...</div>;
  if (loading)     return <div className="admin-loading">✨ Loading Dashboard...</div>;

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="admin-dashboard">
      {/* Header */}
      <div className="admin-header">
        <div>
          <h1>Admin Dashboard</h1>
          <p>Manage events, organizer requests, and users.</p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button className="create-btn" onClick={() => navigate("/admin/banners")}>
            Manage Banners
          </button>
          <button className="create-btn" onClick={() => navigate("/admin/create")}>
            <FaPlus /> New Event
          </button>
        </div>
      </div>

      {fetchError && (
        <div style={{ background: "#fee2e2", color: "#991b1b", padding: "12px 16px", borderRadius: 8, marginBottom: 20, fontSize: 14 }}>
          ⚠️ {fetchError}
        </div>
      )}

      {/* Tabs */}
      <div style={{ display: "flex", gap: 4, marginBottom: 28, borderBottom: "2px solid #e5e7eb", flexWrap: "wrap" }}>
        {[
          { key: "events",              label: `All Events`,         count: events.length,             icon: <FaCalendarAlt /> },
          { key: "pending_events",      label: `Pending Review`,     count: pendingEvents.length,      icon: <FaClipboardList /> },
          { key: "organizer_requests",  label: `Organizer Requests`, count: organizerRequests.length,  icon: <FaUsers /> },
          { key: "all_users",           label: `Users`,              count: allUsers.length,           icon: <FaUsers /> },
        ].map(({ key, label, count, icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            style={{
              padding: "10px 16px",
              background: "none",
              border: "none",
              borderBottom: tab === key ? "3px solid #ff0844" : "3px solid transparent",
              color: tab === key ? "#ff0844" : "#6b7280",
              fontWeight: tab === key ? 700 : 500,
              cursor: "pointer",
              fontSize: 13,
              display: "flex",
              alignItems: "center",
              gap: 6,
              marginBottom: -2,
              whiteSpace: "nowrap",
            }}
          >
            {icon} {label}
            <span style={{ background: tab === key ? "#ff0844" : "#e5e7eb", color: tab === key ? "#fff" : "#374151", borderRadius: 20, padding: "1px 7px", fontSize: 11, fontWeight: 700, marginLeft: 2 }}>
              {count}
            </span>
          </button>
        ))}
      </div>

      {/* ── Tab: All Events ──────────────────────────────────────────────── */}
      {tab === "events" && (
        <div className="events-grid">
          {events.length === 0 ? (
            <div className="empty-state">
              <FaCalendarAlt size={50} />
              <h2>No Events Yet</h2>
              <p>Create your first event to get started.</p>
              <button onClick={() => navigate("/admin/create")}>Create Event</button>
            </div>
          ) : (
            events.map((event) => (
              <div key={event._id} className="event-card-admin">
                <div className="event-info">
                  <img
                    src={getImageSource(event.eventImage)}
                    alt={event.name}
                    className="event-card-img"
                    onError={(e) => { e.target.src = "https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&q=80&w=400"; }}
                  />
                  <div className="text-content">
                    <h3>{event.name}</h3>
                    <p>{event.city} · {event.type}</p>
                    <StatusBadge status={event.status} />
                  </div>
                </div>
                <div className="admin-actions">
                  <button
                    className="action-btn map"
                    onClick={() => navigate(`/admin/map/${event._id}`)}
                  >
                    <FaMapMarkedAlt /> Manage Map
                  </button>
                  <div className="small-actions">
                    <button className="small-btn edit" onClick={() => navigate(`/admin/edit/${event._id}`)}>
                      <FaEdit />
                    </button>
                    <button className="small-btn danger" onClick={() => handleDeleteEvent(event._id)}>
                      <FaTrash />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ── Tab: Pending Events ──────────────────────────────────────────── */}
      {tab === "pending_events" && (
        <div className="events-grid">
          {pendingEvents.length === 0 ? (
            <p style={{ color: "#6b7280", padding: "20px 0" }}>No events pending review. 🎉</p>
          ) : (
            pendingEvents.map((event) => (
              <div key={event._id} className="event-card-admin">
                <div className="event-info">
                  <img
                    src={getImageSource(event.eventImage)}
                    alt={event.name}
                    className="event-card-img"
                    onError={(e) => { e.target.src = "https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&q=80&w=400"; }}
                  />
                  <div className="text-content">
                    <h3>{event.name}</h3>
                    <p>{event.city} · {event.type}</p>
                    <p style={{ fontSize: 12, color: "#6b7280", marginTop: 2 }}>
                      By: {event.createdBy?.name || "Unknown"}
                    </p>
                  </div>
                </div>
                <div className="admin-actions">
                  <div style={{ display: "flex", gap: 8, width: "100%" }}>
                    <button onClick={() => handleApproveEvent(event._id)} style={actionBtn("#059669")}>
                      <FaCheck /> Approve
                    </button>
                    <button onClick={() => handleRejectEvent(event._id)} style={actionBtn("#dc2626")}>
                      <FaTimes /> Reject
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ── Tab: Organizer Requests ──────────────────────────────────────── */}
      {tab === "organizer_requests" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {organizerRequests.length === 0 ? (
            <p style={{ color: "#6b7280", padding: "20px 0" }}>No pending organizer requests. 🎉</p>
          ) : (
            organizerRequests.map((u) => (
              <div key={u._id} style={{ background: "#fff", borderRadius: 12, padding: "20px 24px", boxShadow: "0 2px 10px rgba(0,0,0,0.06)", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <h3 style={{ margin: "0 0 4px", fontSize: 16, fontWeight: 700 }}>{u.name}</h3>
                  <p style={{ margin: "0 0 4px", fontSize: 13, color: "#6b7280" }}>{u.email} · {u.phone || "—"}</p>
                  <p style={{ margin: "0 0 4px", fontSize: 14, fontWeight: 600 }}>{u.organizerApplication?.organizationName}</p>
                  <p style={{ margin: 0, fontSize: 13, color: "#4b5563" }}>{u.organizerApplication?.description}</p>
                  {u.organizerApplication?.website && (
                    <a href={u.organizerApplication.website} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: "#6366f1", display: "block", marginTop: 4 }}>
                      {u.organizerApplication.website}
                    </a>
                  )}
                </div>
                <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
                  <button onClick={() => handleApproveOrganizer(u._id)} style={actionBtn("#059669")}>
                    <FaCheck /> Approve
                  </button>
                  <button onClick={() => handleRejectOrganizer(u._id)} style={actionBtn("#dc2626")}>
                    <FaTimes /> Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ── Tab: All Users ───────────────────────────────────────────────── */}
      {tab === "all_users" && (
        <div style={{ overflowX: "auto" }}>
          {allUsers.length === 0 ? (
            <p style={{ color: "#6b7280", padding: "20px 0" }}>No users found.</p>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", background: "#fff", borderRadius: 12, overflow: "hidden", boxShadow: "0 2px 10px rgba(0,0,0,0.06)" }}>
              <thead>
                <tr style={{ background: "#f9fafb" }}>
                  {["Name", "Email", "Phone", "Role", "Organizer Status", "Joined"].map((h) => (
                    <th key={h} style={{ padding: "12px 16px", textAlign: "left", fontSize: 12, fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: 0.5 }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {allUsers.map((u) => (
                  <tr key={u._id} style={{ borderTop: "1px solid #f3f4f6" }}>
                    <td style={{ padding: "12px 16px", fontWeight: 600, color: "#111827", fontSize: 14 }}>{u.name}</td>
                    <td style={{ padding: "12px 16px", color: "#6b7280", fontSize: 13 }}>{u.email}</td>
                    <td style={{ padding: "12px 16px", color: "#6b7280", fontSize: 13 }}>{u.phone || "—"}</td>
                    <td style={{ padding: "12px 16px" }}>
                      <span style={{ padding: "2px 10px", borderRadius: 20, fontSize: 11, fontWeight: 700, textTransform: "uppercase", background: u.role === "admin" ? "#fee2e2" : u.role === "organizer" ? "#ede9fe" : "#dbeafe", color: u.role === "admin" ? "#991b1b" : u.role === "organizer" ? "#5b21b6" : "#1e40af" }}>
                        {u.role}
                      </span>
                    </td>
                    <td style={{ padding: "12px 16px", color: "#6b7280", fontSize: 13 }}>{u.organizerStatus}</td>
                    <td style={{ padding: "12px 16px", color: "#6b7280", fontSize: 13 }}>
                      {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
};

// small inline button style helper
const actionBtn = (bg) => ({
  flex: 1,
  padding: "8px 12px",
  background: bg,
  color: "#fff",
  border: "none",
  borderRadius: 6,
  cursor: "pointer",
  fontWeight: 600,
  fontSize: 13,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 5,
});

export default AdminDashboard;
