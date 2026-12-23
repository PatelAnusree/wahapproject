import React, { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  FaMapMarkerAlt,
  FaSearch,
  FaQrcode,
  FaChevronDown,
} from "react-icons/fa";
import { useAuth, authHeaders } from "../context/AuthContext";
import API_URL from "../config";
import "./Navbar.css";

const CITIES = ["Hyderabad", "Mumbai", "Delhi", "Bangalore", "Pune", "Chennai", "Kolkata"];
const CITY_STORAGE_KEY = "wahap_selected_city";

function Navbar() {
  const [search, setSearch] = useState("");
  const [selectedCity, setSelectedCity] = useState(
    () => localStorage.getItem(CITY_STORAGE_KEY) || "All"
  );
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isDetecting, setIsDetecting] = useState(false);
  const [showCityModal, setShowCityModal] = useState(false);

  const dropdownRef = useRef(null);
  const navigate = useNavigate();

  const { isLoggedIn, role, user, logout, refreshUser } = useAuth();

  const buildEventsUrl = (nextSearch = search, nextCity = selectedCity) => {
    const query = new URLSearchParams();
    if (nextSearch.trim()) query.set("query", nextSearch.trim());
    if (nextCity && nextCity !== "All") query.set("city", nextCity);
    return `/events${query.toString() ? `?${query.toString()}` : ""}`;
  };

  const applyCitySelection = async (city) => {
    const resolvedCity = city || "All";
    setSelectedCity(resolvedCity);
    localStorage.setItem(CITY_STORAGE_KEY, resolvedCity);
    setIsDropdownOpen(false);

    if (isLoggedIn) {
      try {
        await fetch(`${API_URL}/api/auth/profile`, {
          method: "PUT",
          headers: { "Content-Type": "application/json", ...authHeaders() },
          body: JSON.stringify({ city: resolvedCity }),
        });
        refreshUser();
      } catch (err) {
        console.error("Failed to save city in user profile:", err);
      }
    }

    navigate(buildEventsUrl(search, resolvedCity));
  };

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Ask for location permission on login if user city is not set
  useEffect(() => {
    if (isLoggedIn && user && !user.city) {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            const { latitude: lat, longitude: lng } = pos.coords;
            try {
              const res = await fetch(`${API_URL}/api/location/reverse?lat=${lat}&lng=${lng}`);
              const data = await res.json();
              if (data.city) {
                await applyCitySelection(data.city);
              } else {
                setShowCityModal(true);
              }
            } catch (err) {
              console.error("Error auto-detecting location:", err);
              setShowCityModal(true);
            }
          },
          (err) => {
            console.warn("Location permission denied/failed:", err);
            setShowCityModal(true);
          }
        );
      } else {
        setShowCityModal(true);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn, user]);

  const handleSearchChange = (e) => {
    const value = e.target.value;
    setSearch(value);
    navigate(buildEventsUrl(value, selectedCity));
  };

  const detectLocation = () => {
    if (!navigator.geolocation) {
      alert("Geolocation not supported");
      return;
    }
    setIsDetecting(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        try {
          const res = await fetch(`${API_URL}/api/location/reverse?lat=${lat}&lng=${lng}`);
          const data = await res.json();
          if (data.city) {
            applyCitySelection(data.city);
          } else {
            alert("Select location manually");
          }
        } catch {
          alert("Error detecting location");
        }
        setIsDetecting(false);
        setIsDropdownOpen(false);
      },
      () => {
        alert("Location permission denied");
        setIsDetecting(false);
      }
    );
  };

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  return (
    <>
      <nav className="navbar">
        {/* LEFT */}
        <div className="nav-left">
          <Link to="/" className="logo">WAHAP</Link>

          {/* Search bar on the left */}
          {role !== "admin" && (
            <form className="nav-search" onSubmit={(e) => e.preventDefault()}>
              <FaSearch className="search-icon" />
              <input
                type="text"
                placeholder="Search events..."
                value={search}
                onChange={handleSearchChange}
              />
            </form>
          )}
        </div>

        {/* RIGHT */}
        <div className="nav-right">
          {/* LOCATION */}
          <div className="location-box" ref={dropdownRef}>
            <div
              className="location-display"
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            >
              <FaMapMarkerAlt />
              <span>{selectedCity}</span>
              <FaChevronDown />
            </div>
            {isDropdownOpen && (
              <div className="location-dropdown">
                <div className="dropdown-item" onClick={detectLocation}>
                  {isDetecting ? "Detecting..." : "📍 Use My Location"}
                </div>
                <div className="dropdown-item" onClick={() => applyCitySelection("All")}>
                  All Cities
                </div>
                {CITIES.map((city) => (
                  <div
                    key={city}
                    className="dropdown-item"
                    onClick={() => applyCitySelection(city)}
                  >
                    {city}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Role-specific nav links placed on the right after location */}
          <div className="nav-links">
            {!isLoggedIn && (
              <Link to="/signin" className="nav-link">Login/Register</Link>
            )}

            {isLoggedIn && role === "user" && (
              <>
                <Link to="/profile" className="nav-link">Profile</Link>
                <button onClick={handleLogout} className="nav-link logout-btn-inline">Logout</button>
              </>
            )}

            {isLoggedIn && role === "organizer" && (
              <>
                <Link to="/organizer" className="nav-link">My Events</Link>
                <Link to="/organizer/create" className="nav-link">Create Event</Link>
                <Link to="/profile" className="nav-link">Profile</Link>
                <button onClick={handleLogout} className="nav-link logout-btn-inline">Logout</button>
              </>
            )}

            {isLoggedIn && role === "admin" && (
              <>
                <Link to="/admin" className="nav-link">Dashboard</Link>
                <Link to="/admin?tab=all_users" className="nav-link">Users</Link>
                <Link to="/admin?tab=organizer_requests" className="nav-link">Organizer Requests</Link>
                <Link to="/admin/banners" className="nav-link">Banners</Link>
                <button onClick={handleLogout} className="nav-link logout-btn-inline">Logout</button>
              </>
            )}
          </div>

          {/* QR — logged-in users only */}
          {isLoggedIn && (
            <button className="qr-btn" onClick={() => navigate("/scan-qr")}>
              <FaQrcode /> Scan QR
            </button>
          )}

          {/* Greeting */}
          {isLoggedIn && user && (
            <span className="user-greeting" style={{ fontSize: 13, fontWeight: 600, color: "#475569", marginLeft: 4 }}>
              Hi, {user.name?.split(" ")[0]}
            </span>
          )}
        </div>
      </nav>

      {/* City selection modal overlay */}
      {showCityModal && (
        <div className="city-modal-overlay">
          <div className="city-modal-card">
            <h3>Select Your City</h3>
            <p>Please select a city to see customized events and updates.</p>
            <div className="city-modal-buttons">
              {CITIES.map((city) => (
                <button
                  key={city}
                  className="city-modal-btn"
                  onClick={async () => {
                    await applyCitySelection(city);
                    setShowCityModal(false);
                  }}
                >
                  {city}
                </button>
              ))}
            </div>
            <button
              className="city-modal-skip"
              onClick={() => setShowCityModal(false)}
            >
              Skip for now
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export default Navbar;
