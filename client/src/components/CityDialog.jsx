import { useEffect, useRef } from "react";
import { CITIES } from "../constants/cities";

/** Asks a newly signed-in person which city they want events for. */
function CityDialog({ onChoose, onClose }) {
  const first = useRef(null);
  useEffect(() => {
    first.current?.focus();
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="dialog-backdrop">
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="city-title">
        <h2 id="city-title">Which city are you in?</h2>
        <p>You will see events there first. You can change this at any time.</p>
        <div className="dialog-options">
          {CITIES.map((city, i) => (
            <button key={city} ref={i ? undefined : first} type="button" className="btn" onClick={() => onChoose(city)}>{city}</button>
          ))}
        </div>
        <button type="button" className="back-link" onClick={onClose}>Skip for now</button>
      </div>
    </div>
  );
}

export default CityDialog;
