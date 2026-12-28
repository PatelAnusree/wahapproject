import { FaInstagram, FaLinkedin, FaTwitter } from "react-icons/fa";
import { Link } from "react-router-dom";
import Logo from "./Logo";
import { formatTypeLabel } from "../constants/eventTypes";
import "./Footer.css";

const TYPES = ["music", "comedy", "fest", "workshop", "exhibition"];
const SOCIAL = [
  { href: "https://instagram.com/wahap_official", label: "Instagram", Icon: FaInstagram },
  { href: "https://twitter.com/wahap_live", label: "Twitter", Icon: FaTwitter },
  { href: "https://linkedin.com/company/wahap-events", label: "LinkedIn", Icon: FaLinkedin },
];

function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <div className="footer-about">
          <div className="footer-logo"><Logo /></div>
          <p>Events across India, with a map for every step once you are inside.</p>
        </div>
        <nav aria-label="Events by type">
          <h2>Find events</h2>
          <ul>
            <li><Link to="/events">All events</Link></li>
            {TYPES.map((type) => <li key={type}><Link to={`/events?type=${type}`}>{formatTypeLabel(type)}</Link></li>)}
          </ul>
        </nav>
        <nav aria-label="More from WAHAP">
          <h2>At the venue</h2>
          <ul>
            <li><Link to="/scan-qr">Scan a QR code</Link></li>
            <li><Link to="/become-organizer">Organize an event</Link></li>
          </ul>
        </nav>
        <div>
          <h2>Contact</h2>
          <ul>
            <li><a href="mailto:wahap123@gmail.com">wahap123@gmail.com</a></li>
            <li><a href="tel:+919876543210">+91 98765 43210</a></li>
            <li className="footer-social">
              {SOCIAL.map(({ href, label, Icon }) => (
                <a key={label} href={href} target="_blank" rel="noopener noreferrer" aria-label={`WAHAP on ${label}`}><Icon aria-hidden="true" /></a>
              ))}
            </li>
          </ul>
        </div>
      </div>
      <p className="footer-end">© {new Date().getFullYear()} WAHAP</p>
    </footer>
  );
}

export default Footer;
