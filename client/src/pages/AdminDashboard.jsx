import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  FaCalendarAlt, FaCheck, FaClipboardList, FaEdit, FaExternalLinkAlt, FaImages, FaMapMarkedAlt,
  FaPlus, FaSearch, FaTimes, FaTrash, FaUserPlus, FaUsers,
} from "react-icons/fa";
import API_URL from "../config";
import { authHeaders } from "../context/AuthContext";
import { formatTypeLabel } from "../constants/eventTypes";
import "./AdminDashboard.css";

const FALLBACK_IMAGE = "https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&q=80&w=400";
const STATUS_LABELS = { approved: "Approved", pending: "Waiting for review", rejected: "Rejected" };
const ROLE_LABELS = { user: "Attendee", organizer: "Organizer", admin: "Admin" };

/** Resolves to the response data, or throws an Error with the server's message. */
const request = async (path, options = {}) => {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: { "Content-Type": "application/json", ...authHeaders() },
    });
  } catch {
    throw new Error("Could not reach the server. Check your connection and try again.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message || "The server could not do that. Please try again.");
  return data;
};

const imageUrl = (path) => {
  if (!path || path.includes("placeholder")) return FALLBACK_IMAGE;
  return path.startsWith("http") ? path : `${API_URL}/${path.replace(/\\/g, "/")}`;
};

const formatDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "";
};
const eventDates = ({ date, endDate }) => {
  const [from, to] = [formatDate(date), formatDate(endDate)];
  return from && to && from !== to ? `${from} – ${to}` : from || "Date not set";
};
const isPast = ({ date, endDate }) => {
  const last = new Date(endDate || date || NaN);
  if (Number.isNaN(last.getTime())) return false;
  last.setHours(23, 59, 59, 999);
  return last < new Date();
};
const matches = (text, ...values) => values.some((value) => String(value || "").toLowerCase().includes(text.trim().toLowerCase()));

const SearchBox = ({ value, onChange, label }) => (
  <div className="ad-search">
    <FaSearch aria-hidden="true" />
    <input type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} />
  </div>
);

const Empty = ({ icon, title, children }) => (
  <div className="ad-empty">
    {icon}
    <h3>{title}</h3>
    {children}
  </div>
);

function EventCard({ event, busy, onApprove, onReject, onDelete }) {
  const status = event.status || "approved";
  return (
    <article className="ad-event">
      <img
        src={imageUrl(event.eventImage)}
        alt=""
        onError={(e) => {
          if (e.target.src !== FALLBACK_IMAGE) e.target.src = FALLBACK_IMAGE;
        }}
      />
      <div className="ad-event-body">
        <div className="ad-badges">
          <span className={`ad-badge is-${status}`}>{STATUS_LABELS[status]}</span>
          {isPast(event) && <span className="ad-badge">Past</span>}
        </div>
        <h3>{event.name}</h3>
        <p>{eventDates(event)}</p>
        <p>{event.city} · {formatTypeLabel(event.type)}</p>
        <p>By {event.createdBy?.name || "an unknown organizer"}</p>
        {status === "rejected" && event.statusNote && <p className="ad-note">Reason: {event.statusNote}</p>}

        {status === "pending" && (
          <div className="ad-actions">
            <button type="button" className="ad-button is-approve" disabled={busy} onClick={() => onApprove(event)}><FaCheck /> Approve</button>
            <button type="button" className="ad-button is-reject" disabled={busy} onClick={() => onReject(event)}><FaTimes /> Reject</button>
          </div>
        )}
        <div className="ad-actions">
          <Link className="ad-button" to={`/admin/map/${event._id}`}><FaMapMarkedAlt /> Map</Link>
          <Link className="ad-button" to={`/admin/edit/${event._id}`}><FaEdit /> Edit</Link>
          <Link className="ad-button is-icon" to={`/event/${event._id}`} aria-label={`View ${event.name}`} title="View event page"><FaExternalLinkAlt /></Link>
          <button type="button" className="ad-button is-icon is-reject" disabled={busy} aria-label={`Delete ${event.name}`} title="Delete" onClick={() => onDelete(event)}><FaTrash /></button>
        </div>
      </div>
    </article>
  );
}

function AdminDashboard() {
  const [events, setEvents] = useState([]);
  const [requests, setRequests] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [problems, setProblems] = useState([]);
  const [message, setMessage] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [params, setParams] = useSearchParams();

  const fetchAll = useCallback(async () => {
    // One failing list must not hide the others.
    const [eventList, organizerRequests, userList] = await Promise.allSettled([
      request("/api/events?all=true"),
      request("/api/organizer/requests"),
      request("/api/auth/users"),
    ]);
    if (eventList.status === "fulfilled") setEvents(eventList.value);
    if (organizerRequests.status === "fulfilled") setRequests(organizerRequests.value.requests);
    if (userList.status === "fulfilled") setUsers(userList.value.users);
    setProblems(
      [[eventList, "events"], [organizerRequests, "organizer requests"], [userList, "people"]]
        .filter(([result]) => result.status === "rejected")
        .map(([result, name]) => `Could not load ${name}: ${result.reason.message}`)
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const pending = useMemo(() => events.filter((event) => event.status === "pending"), [events]);
  const tabs = [
    { key: "events", label: "All events", count: events.length, icon: <FaCalendarAlt /> },
    { key: "pending_events", label: "Waiting for review", count: pending.length, icon: <FaClipboardList />, attention: true },
    { key: "organizer_requests", label: "Organizer requests", count: requests.length, icon: <FaUserPlus />, attention: true },
    { key: "all_users", label: "People", count: users.length, icon: <FaUsers /> },
  ];
  const tab = tabs.some(({ key }) => key === params.get("tab")) ? params.get("tab") : "events";
  const openTab = (key) => {
    setSearch("");
    setParams(key === "events" ? {} : { tab: key });
  };

  const run = async (id, action, success) => {
    setBusyId(id);
    setMessage(null);
    try {
      await action();
      setMessage({ type: "success", text: success });
      await fetchAll();
    } catch (error) {
      setMessage({ type: "error", text: error.message });
    } finally {
      setBusyId(null);
    }
  };

  const put = (path, body) => request(path, { method: "PUT", ...(body ? { body: JSON.stringify(body) } : {}) });
  const askReason = () => window.prompt("Reason (optional, the organizer will see it):");

  const eventActions = {
    onApprove: (event) => run(event._id, () => put(`/api/events/${event._id}/approve`), `“${event.name}” is approved and public.`),
    onReject: (event) => {
      const note = askReason();
      if (note !== null) run(event._id, () => put(`/api/events/${event._id}/reject`, { note }), `“${event.name}” was rejected.`);
    },
    onDelete: (event) => {
      if (window.confirm(`Delete “${event.name}” with its map and reviews? This cannot be undone.`)) {
        run(event._id, () => request(`/api/events/${event._id}`, { method: "DELETE" }), `“${event.name}” was deleted.`);
      }
    },
  };
  const decideRequest = (person, decision) => {
    const note = decision === "reject" ? askReason() : "";
    if (note === null) return;
    run(
      person._id,
      () => put(`/api/organizer/requests/${person._id}/${decision}`, { note }),
      decision === "approve" ? `${person.name} is now an organizer.` : `${person.name}'s request was rejected.`
    );
  };

  if (loading) return <div className="admin-loading">Loading dashboard…</div>;

  const shownEvents = (tab === "pending_events" ? pending : events).filter(
    (event) =>
      (tab === "pending_events" || status === "all" || (event.status || "approved") === status) &&
      matches(search, event.name, event.city, event.type, event.createdBy?.name)
  );
  const shownUsers = users.filter((person) => matches(search, person.name, person.email, person.phone, ROLE_LABELS[person.role]));

  return (
    <main className="ad-page">
      <header className="ad-header">
        <div>
          <h1>Admin Dashboard</h1>
          <p>Review events, manage organizers and look after every venue map.</p>
        </div>
        <div className="ad-actions">
          <Link className="ad-button" to="/admin/banners"><FaImages /> Banners</Link>
          <Link className="ad-button is-primary" to="/admin/create"><FaPlus /> New event</Link>
        </div>
      </header>

      {problems.map((problem) => <p key={problem} className="ad-message is-error" role="alert">{problem}</p>)}
      {message && <p className={`ad-message is-${message.type}`} role={message.type === "error" ? "alert" : "status"}>{message.text}</p>}

      <nav className="ad-tabs" aria-label="Dashboard sections">
        {tabs.map(({ key, label, count, icon, attention }) => (
          <button
            key={key}
            type="button"
            className={`ad-tab ${attention && count ? "needs-attention" : ""}`}
            aria-current={tab === key ? "page" : undefined}
            onClick={() => openTab(key)}
          >
            <span className="ad-tab-icon">{icon}</span>
            <span className="ad-tab-count">{count}</span>
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {(tab === "events" || tab === "pending_events") && (
        <section aria-label={tab === "events" ? "All events" : "Events waiting for review"}>
          <div className="ad-filters">
            <SearchBox label="Search events" value={search} onChange={setSearch} />
            {tab === "events" && (
              <select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="all">Every status</option>
                {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            )}
          </div>
          {shownEvents.length ? (
            <div className="ad-events">
              {shownEvents.map((event) => (
                <EventCard key={event._id} event={event} busy={busyId === event._id} {...eventActions} />
              ))}
            </div>
          ) : (
            <Empty icon={<FaCalendarAlt />} title={search || status !== "all" ? "No events match" : tab === "events" ? "No events yet" : "Nothing to review"}>
              <p>{search || status !== "all" ? "Try another search or status." : tab === "events" ? "Create the first one to get started." : "New events from organizers will appear here."}</p>
            </Empty>
          )}
        </section>
      )}

      {tab === "organizer_requests" && (
        <section className="ad-requests" aria-label="Organizer requests">
          {requests.length ? requests.map((person) => {
            const application = person.organizerApplication || {};
            const safeWebsite = /^https?:\/\//i.test(application.website || "") ? application.website : null;
            return (
              <article key={person._id} className="ad-request">
                <div>
                  <h3>{application.organizationName || person.name}</h3>
                  <p>{person.name} · {person.email}{application.phone || person.phone ? ` · ${application.phone || person.phone}` : ""}</p>
                  <p>{application.description}</p>
                  {safeWebsite && <a href={safeWebsite} target="_blank" rel="noopener noreferrer">{safeWebsite}</a>}
                </div>
                <div className="ad-actions">
                  <button type="button" className="ad-button is-approve" disabled={busyId === person._id} onClick={() => decideRequest(person, "approve")}><FaCheck /> Approve</button>
                  <button type="button" className="ad-button is-reject" disabled={busyId === person._id} onClick={() => decideRequest(person, "reject")}><FaTimes /> Reject</button>
                </div>
              </article>
            );
          }) : (
            <Empty icon={<FaUserPlus />} title="No requests waiting"><p>People who apply to become organizers will appear here.</p></Empty>
          )}
        </section>
      )}

      {tab === "all_users" && (
        <section aria-label="People">
          <div className="ad-filters"><SearchBox label="Search people" value={search} onChange={setSearch} /></div>
          {shownUsers.length ? (
            <div className="ad-table">
              <table>
                <thead><tr>{["Name", "Email", "Phone", "Role", "Joined"].map((title) => <th key={title} scope="col">{title}</th>)}</tr></thead>
                <tbody>
                  {shownUsers.map((person) => (
                    <tr key={person._id}>
                      <td><strong>{person.name}</strong></td>
                      <td>{person.email}</td>
                      <td>{person.phone || "–"}</td>
                      <td><span className={`ad-badge is-${person.role}`}>{ROLE_LABELS[person.role] || "Attendee"}</span></td>
                      <td>{formatDate(person.createdAt) || "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty icon={<FaUsers />} title="No one matches"><p>Try another name, email or role.</p></Empty>
          )}
        </section>
      )}
    </main>
  );
}

export default AdminDashboard;
