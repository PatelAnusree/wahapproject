import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "./mapApi";

const SAVE_DELAY = 1000;

/**
 * Saves the document shortly after each change, one request at a time.
 * `send(document, revision)` must resolve to the saved draft.
 * Status: "saved" | "pending" | "saving" | "error" | "conflict".
 */
export const useAutosave = (document, initialRevision, send) => {
  const [status, setStatus] = useState("saved");
  const [error, setError] = useState("");
  const latest = useRef(document);
  const saved = useRef(document);
  const revision = useRef(initialRevision);
  const running = useRef(null);
  const blocked = useRef(false);
  const sendRef = useRef(send);
  sendRef.current = send;

  /** Resolves to true once everything up to now is stored. Calls share one run. */
  const flush = useCallback(() => {
    const run = async () => {
      while (latest.current !== saved.current && !blocked.current) {
        const sending = latest.current;
        setStatus("saving");
        try {
          const draft = await sendRef.current(sending, revision.current);
          revision.current = draft.revision;
          saved.current = sending;
        } catch (failure) {
          blocked.current = failure?.response?.status === 409;
          setError(errorMessage(failure, "Could not save the map."));
          setStatus(blocked.current ? "conflict" : "error");
          return false;
        }
      }
      if (blocked.current) return false;
      setStatus("saved");
      return true;
    };
    if (!running.current) {
      running.current = run().finally(() => {
        running.current = null;
      });
    }
    return running.current;
  }, []);

  useEffect(() => {
    latest.current = document;
    if (document === saved.current || blocked.current) return undefined;
    setStatus("pending");
    const timer = setTimeout(flush, SAVE_DELAY);
    return () => clearTimeout(timer);
  }, [document, flush]);

  // Leaving the page: ask first. Leaving the editor: save in the background.
  useEffect(() => {
    const warn = (event) => {
      if (latest.current !== saved.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      flush();
    };
  }, [flush]);

  /** Continue from a server copy. `storedDocument` is what the server now holds. */
  const adopt = useCallback((nextRevision, storedDocument) => {
    revision.current = nextRevision;
    blocked.current = false;
    saved.current = storedDocument;
    if (storedDocument) latest.current = storedDocument;
    setError("");
    setStatus(storedDocument ? "saved" : "pending");
  }, []);

  return { status, error, flush, adopt, getRevision: () => revision.current };
};
