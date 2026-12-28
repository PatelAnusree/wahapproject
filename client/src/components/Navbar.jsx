import { useCallback, useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { FaBars, FaChevronDown, FaMapMarkerAlt, FaQrcode, FaSearch, FaTimes } from "react-icons/fa";
import CityDialog from "./CityDialog";
import Logo from "./Logo";
import { useAuth, authHeaders } from "../context/AuthContext";
import { ALL_CITIES, CITIES, getCity, onCityChange, setCity } from "../constants/cities";
import API_URL from "../config";
import "./Navbar.css";

// Each role's own pages. "Dashboard" always means the signed-in person's own dashboard.
const LINKS = {
  user: [{ to: "/profile", label: "Profile" }],
  organizer: [
    { to: "/organizer", label: "Dashboard" },
    { to: "/organizer/create", label: "Create event" },
    { to: "/profile", label: "Profile" },
  ],
  admin: [
    { to: "/admin", label: "Admin Dashboard" },
    { to: "/organizer", label: "My events" },
    { to: "/admin/banners", label: "Banners" },
    { to: "/profile", label: "Profile" },
  ],
};

/** Resolves to the name of the city the browser says we are in. */
const locateCity = () =>
  new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("This browser cannot share your location. Choose a city instead."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const res = await fetch(`${API_URL}/api/location/reverse?lat=${coords.latitude}&lng=${coords.longitude}`);
          const { city } = await res.json();
          if (!city) throw new Error();
          resolve(city);
        } catch {
          reject(new Error("Your city could not be found. Choose one instead."));
        }
      },
      () => reject(new Error("Location is turned off for this site. Choose a city instead."))
    );
  });

function Navbar() {
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { isLoggedIn, role, user, logout, refreshUser } = useAuth();

  const onEvents = pathname === "/events";
  const urlSearch = onEvents ? params.get("query") || "" : "";
  const [search, setSearch] = useState(urlSearch);
  const [city, setShownCity] = useState(getCity);
  const [cityOpen, setCityOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [askCity, setAskCity] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const cityRef = useRef(null);

  useEffect(() => onCityChange(() => setShownCity(getCity())), []);
  useEffect(() => setSearch(urlSearch), [urlSearch]);
  useEffect(() => {
    setMenuOpen(false);
    setCityOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!cityOpen) return undefined;
    const onDown = (e) => !cityRef.current?.contains(e.target) && setCityOpen(false);
    const onKey = (e) => e.key === "Escape" && setCityOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [cityOpen]);

  const showEvents = (nextSearch, { replace = false } = {}) => {
    // Keeps the type filter while searching within the events page.
    const query = new URLSearchParams(onEvents ? params : undefined);
    query.delete("city");
    if (nextSearch.trim()) query.set("query", nextSearch.trim());
    else query.delete("query");
    navigate(`/events${query.toString() ? `?${query}` : ""}`, { replace });
  };

  const chooseCity = async (nextCity, { open = true } = {}) => {
    setCity(nextCity);
    setCityOpen(false);
    setLocationError("");
    if (isLoggedIn) {
      try {
        await fetch(`${API_URL}/api/auth/profile`, {
          method: "PUT",
          headers: { "Content-Type": "application/json", ...authHeaders() },
          body: JSON.stringify({ city: nextCity }),
        });
        refreshUser();
      } catch (err) {
        console.error("Failed to save the city:", err);
      }
    }
    if (open) showEvents(search);
  };

  // Ask once after signing in. Admins manage every city, so they are not asked.
  useEffect(() => {
    if (!isLoggedIn || !user || role === "admin" || user.city) return;
    locateCity().then((found) => chooseCity(found, { open: false }), () => setAskCity(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn, user]);

  const useMyLocation = async () => {
    setLocating(true);
    setLocationError("");
    try {
      await chooseCity(await locateCity());
    } catch (error) {
      setLocationError(error.message);
    } finally {
      setLocating(false);
    }
  };

  const closeCityDialog = useCallback(() => setAskCity(false), []);
  const linkClass = ({ isActive }) => `nav-link ${isActive ? "is-current" : ""}`;

  return (
    <>
      <header className="nav">
        <div className="nav-inner">
          <Link to="/" className="nav-logo"><Logo /></Link>

          {role !== "admin" && pathname !== "/" && (
            <form
              className={`nav-search ${onEvents ? "is-events" : ""}`}
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                showEvents(search);
              }}
            >
              <FaSearch aria-hidden="true" />
              <input
                type="search"
                aria-label="Search events"
                placeholder="Search events"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  if (onEvents) showEvents(e.target.value, { replace: true });
                }}
              />
            </form>
          )}

          <div className="nav-city" ref={cityRef}>
            <button type="button" className="nav-link" aria-expanded={cityOpen} onClick={() => setCityOpen(!cityOpen)}>
              <FaMapMarkerAlt aria-hidden="true" />
              <span><span className="visually-hidden">City: </span>{city === ALL_CITIES ? "All cities" : city}</span>
              <FaChevronDown aria-hidden="true" size={12} />
            </button>
            {cityOpen && (
              <div className="nav-city-list">
                <button type="button" onClick={useMyLocation} disabled={locating}>{locating ? "Finding your city…" : "Use my location"}</button>
                {locationError && <p role="alert">{locationError}</p>}
                {[ALL_CITIES, ...CITIES].map((name) => (
                  <button key={name} type="button" aria-current={name === city || undefined} onClick={() => chooseCity(name)}>
                    {name === ALL_CITIES ? "All cities" : name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button type="button" className="nav-menu-button" aria-expanded={menuOpen} aria-controls="nav-menu" onClick={() => setMenuOpen(!menuOpen)}>
            {menuOpen ? <FaTimes aria-hidden="true" /> : <FaBars aria-hidden="true" />}
            <span className="visually-hidden">Menu</span>
          </button>

          <nav id="nav-menu" className={`nav-menu ${menuOpen ? "is-open" : ""}`} aria-label="Main">
            <NavLink to="/events" end className={linkClass}>Events</NavLink>
            {isLoggedIn ? (
              <>
                {(LINKS[role] || LINKS.user).map(({ to, label }) => <NavLink key={to} to={to} end className={linkClass}>{label}</NavLink>)}
                <NavLink to="/scan-qr" className={linkClass}><FaQrcode aria-hidden="true" /> Scan QR</NavLink>
                {user && <span className="nav-hello">Hi, {user.name?.split(" ")[0]}</span>}
                <button
                  type="button"
                  className="nav-link"
                  onClick={() => {
                    logout();
                    navigate("/");
                  }}
                >
                  Log out
                </button>
              </>
            ) : (
              <Link to="/signin" className="btn is-primary is-small">Sign in</Link>
            )}
          </nav>
        </div>
      </header>

      {askCity && (
        <CityDialog
          onClose={closeCityDialog}
          onChoose={(name) => {
            setAskCity(false);
            chooseCity(name, { open: false });
          }}
        />
      )}
    </>
  );
}

export default Navbar;
