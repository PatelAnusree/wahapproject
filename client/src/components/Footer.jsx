import { Fragment } from "react";
import { Link } from "react-router-dom";
import Logo from "./Logo";
import { useAuth } from "../context/AuthContext";
import { CITIES } from "../constants/cities";
import "./Footer.css";

const EMAIL = "wahap123@gmail.com";

function Footer() {
  const { role } = useAuth();
  const manages = role === "organizer" || role === "admin";
  return (
    <footer className="footer">
      <div className="footer-inner">
        <p className="footer-cities">
          What’s on in{" "}
          {CITIES.map((city, i) => (
            <Fragment key={city}>
              {i > 0 && (i === CITIES.length - 1 ? " and " : ", ")}
              <Link to={`/events?city=${city}`}>{city}</Link>
            </Fragment>
          ))}
        </p>
        <div className="footer-base">
          <Link to="/" className="footer-logo"><Logo /></Link>
          <nav aria-label="Footer">
            <Link to="/events">All events</Link>
            <Link to="/scan-qr">Scan a QR code</Link>
            <Link to={manages ? "/organizer" : "/become-organizer"}>{manages ? "Your events" : "Host an event"}</Link>
            <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
          </nav>
          <small>© {new Date().getFullYear()} WAHAP</small>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
