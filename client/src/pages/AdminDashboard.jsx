import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FaCheck, FaEdit, FaMapMarkedAlt, FaPlus, FaTimes, FaTrash } from "react-icons/fa";
import API_URL from "../config";
import { authHeaders } from "../context/AuthContext";
import EventImage from "../components/EventImage";
import { formatTypeLabel } from "../constants/eventTypes";
import { isPast, longDate } from "../utils/events";
import "./AdminDashboard.css";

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

const matches = (text, ...values) => values.some((value) => String(value || "").toLowerCase().includes(text.trim().toLowerCase()));

const SearchBox = ({ value, onChange, label }) => (
  <input className="input" type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} />
);

const Empty = ({ title, children }) => (
  <div className="empty">
    <h2>{title}</h2>
    {children}
  </div>
);

function EventCard({ event, busy, onApprove, onReject, onDelete }) {
  const status = event.status || "approved";
  return (
    <article className="ad-event">
      <EventImage event={event} />
      <div className="ad-event-body">
        <h3><Link to={`/event/${event._id}`}>{event.name}</Link></h3>
        <p>{longDate(event)}</p>
        <p>{formatTypeLabel(event.type)}, {event.city}. By {event.createdBy?.name || "an unknown organizer"}</p>
        {status === "rejected" && event.statusNote && <p className="ad-note">Reason: {event.statusNote}</p>}
      </div>
      <div className="ad-badges">
        <span className={`badge is-${status}`}>{STATUS_LABELS[status]}</span>
        {isPast(event) && <span className="badge">Past</span>}
      </div>
      <div className="ad-actions">
        {status === "pending" && (
          <>
            <button type="button" className="btn is-small is-primary" disabled={busy} onClick={() => onApprove(event)}><FaCheck aria-hidden="true" /> Approve</button>
            <button type="button" className="btn is-small is-danger" disabled={busy} onClick={() => onReject(event)}><FaTimes aria-hidden="true" /> Reject</button>
          </>
        )}
        <Link className="btn is-small" to={`/admin/map/${event._id}`}><FaMapMarkedAlt aria-hidden="true" /> Map</Link>
        <Link className="btn is-small" to={`/admin/edit/${event._id}`}><FaEdit aria-hidden="true" /> Edit</Link>
        <button type="button" className="btn is-small is-danger" disabled={busy} aria-label={`Delete ${event.name}`} title="Delete" onClick={() => onDelete(event)}><FaTrash aria-hidden="true" /></button>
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
    { key: "events", label: "All events", count: events.length },
    { key: "pending_events", label: "Waiting for review", count: pending.length, attention: true },
    { key: "organizer_requests", label: "Organizer requests", count: requests.length, attention: true },
    { key: "all_users", label: "People", count: users.length },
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

  if (loading) return <main className="loading" role="status">Loading the dashboard…</main>;

  const shownEvents = (tab === "pending_events" ? pending : events).filter(
    (event) =>
      (tab === "pending_events" || status === "all" || (event.status || "approved") === status) &&
      matches(search, event.name, event.city, event.type, event.createdBy?.name)
  );
  const shownUsers = users.filter((person) => matches(search, person.name, person.email, person.phone, ROLE_LABELS[person.role]));

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>Admin Dashboard</h1>
          <p>Review events, manage organizers and look after every venue map.</p>
        </div>
        <Link className="btn is-primary" to="/admin/create"><FaPlus aria-hidden="true" /> Create event</Link>
      </div>

      {problems.map((problem) => <p key={problem} className="notice is-error" role="alert">{problem}</p>)}
      {message && <p className={`notice is-${message.type}`} role={message.type === "error" ? "alert" : "status"}>{message.text}</p>}

      <nav className="ad-tabs" aria-label="Dashboard sections">
        {tabs.map(({ key, label, count, attention }) => (
          <button
            key={key}
            type="button"
            className={`ad-tab ${attention && count ? "needs-attention" : ""}`}
            aria-current={tab === key ? "page" : undefined}
            onClick={() => openTab(key)}
          >
            {label} <span className="ad-tab-count">{count}</span>
          </button>
        ))}
      </nav>

      {(tab === "events" || tab === "pending_events") && (
        <section aria-label={tab === "events" ? "All events" : "Events waiting for review"}>
          <div className="ad-filters">
            <SearchBox label="Search events" value={search} onChange={setSearch} />
            {tab === "events" && (
              <select className="input" aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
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
            <Empty title={search || status !== "all" ? "No events match" : tab === "events" ? "No events yet" : "Nothing to review"}>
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
                  <p>{[person.name, person.email, application.phone || person.phone].filter(Boolean).join(", ")}</p>
                  <p>{application.description}</p>
                  {safeWebsite && <a href={safeWebsite} target="_blank" rel="noopener noreferrer">{safeWebsite}</a>}
                </div>
                <div className="ad-actions">
                  <button type="button" className="btn is-small is-primary" disabled={busyId === person._id} onClick={() => decideRequest(person, "approve")}><FaCheck /> Approve</button>
                  <button type="button" className="btn is-small is-danger" disabled={busyId === person._id} onClick={() => decideRequest(person, "reject")}><FaTimes /> Reject</button>
                </div>
              </article>
            );
          }) : (
            <Empty title="No requests waiting"><p>People who apply to become organizers will appear here.</p></Empty>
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
                      <td><span className={`badge is-${person.role}`}>{ROLE_LABELS[person.role] || "Attendee"}</span></td>
                      <td>{person.createdAt ? longDate({ date: person.createdAt }) : "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="No one matches"><p>Try another name, email or role.</p></Empty>
          )}
        </section>
      )}
    </main>
  );
}

export default AdminDashboard;
