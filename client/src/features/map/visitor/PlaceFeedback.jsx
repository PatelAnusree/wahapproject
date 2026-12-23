import { useEffect, useState } from "react";
import { useAuth } from "../../../context/AuthContext";
import { fetchFeedback, sendFeedback } from "./visitorApi";

/** Comments left by visitors, and the form to add one. */
function PlaceFeedback({ eventId, stallId, onSent }) {
  const { user } = useAuth();
  const [comments, setComments] = useState(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    setComments(null);
    fetchFeedback(stallId).then(
      (list) => current && setComments(list),
      () => current && setError("Comments could not be loaded.")
    );
    return () => {
      current = false;
    };
  }, [stallId]);

  const submit = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSending(true);
    setError("");
    try {
      await sendFeedback({ username: user.name, stallId, eventId, feedback: text.trim() });
      setText("");
      onSent();
      setComments(await fetchFeedback(stallId));
    } catch {
      setError("Your comment could not be sent. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const shown = (comments || []).filter(({ feedback }) => feedback);
  return (
    <section className="pm-feedback">
      <h4>Comments</h4>
      {error && <p className="fp-message" role="alert">{error}</p>}
      {!comments && !error && <p className="pm-muted">Loading comments…</p>}
      {comments && !shown.length && <p className="pm-muted">No comments yet.</p>}
      {shown.length > 0 && (
        <ul>{shown.map(({ _id, username, feedback }) => <li key={_id}><strong>{username}</strong> {feedback}</li>)}</ul>
      )}
      {user ? (
        <form onSubmit={submit}>
          <textarea aria-label="Your comment" placeholder="Been here? Share your experience" maxLength={1000} rows={2} value={text} onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="pm-button" disabled={sending || !text.trim()}>{sending ? "Sending…" : "Mark visited and send"}</button>
        </form>
      ) : (
        <p className="pm-muted">Sign in to leave a comment.</p>
      )}
    </section>
  );
}

export default PlaceFeedback;
