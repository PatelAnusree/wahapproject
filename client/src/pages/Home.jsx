import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FaChevronLeft, FaChevronRight } from "react-icons/fa";
import axios from "axios";
import API_URL from "../config";
import EventCard, { EventCardsLoading, EventGrid } from "../components/EventCard";
import VenueDemo from "../components/VenueDemo";
import { useAuth } from "../context/AuthContext";
import { ALL_CITIES, CITIES, getCity, onCityChange, setCity } from "../constants/cities";
import { formatTypeLabel, normalizeType } from "../constants/eventTypes";
import { DEFAULT_HERO_BANNERS, fetchHeroBanners } from "../constants/heroBanners";
import { byDate } from "../utils/events";
import { useInView } from "../utils/useInView";
import "./Home.css";

const SHOWN = 9;
const BANNER_TIME = 6000;

function Hero() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [city, setChosenCity] = useState(getCity);
  useEffect(() => onCityChange(() => setChosenCity(getCity())), []);
  const cities = [...new Set([ALL_CITIES, ...CITIES, city])];

  return (
    <section className="hero">
      <div className="hero-inner">
        <div>
          <h1>Find the event. Then find your way around it.</h1>
          <p>Browse events across India. Once you are there, WAHAP draws the way to any stall, stage or restroom.</p>
          <form
            className="hero-search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              setCity(city);
              navigate(`/events${search.trim() ? `?query=${encodeURIComponent(search.trim())}` : ""}`);
            }}
          >
            <label className="field">
              <span>What</span>
              <input className="input" type="search" placeholder="Name, type or venue" value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
            <label className="field">
              <span>Where</span>
              <select className="input" value={city} onChange={(e) => setChosenCity(e.target.value)}>
                {cities.map((name) => <option key={name} value={name}>{name === ALL_CITIES ? "All cities" : name}</option>)}
              </select>
            </label>
            <button type="submit" className="btn is-primary">Find events</button>
          </form>
        </div>
        <VenueDemo />
      </div>
    </section>
  );
}

/** The pictures admins choose on the Banners page. */
function Banners() {
  const [banners, setBanners] = useState(DEFAULT_HERO_BANNERS);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    fetchHeroBanners().then(
      (list) => {
        setBanners(list);
        setIndex(0);
      },
      () => {}
    );
  }, []);

  useEffect(() => {
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (paused || still || banners.length < 2) return undefined;
    const timer = setTimeout(() => setIndex((index + 1) % banners.length), BANNER_TIME);
    return () => clearTimeout(timer);
  }, [banners, index, paused]);

  const step = (by) => setIndex((index + by + banners.length) % banners.length);
  if (!banners.length) return null;
  return (
    <section
      className="banners" aria-label="Featured"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
    >
      {banners.map(({ _id, id, image, alt }, i) => (
        <img key={_id || id} className={i === index ? "is-shown" : ""} src={image} alt={i === index ? alt : ""} aria-hidden={i !== index} />
      ))}
      {banners.length > 1 && (
        <div className="banners-controls">
          <button type="button" aria-label="Previous picture" onClick={() => step(-1)}><FaChevronLeft /></button>
          <span aria-live={paused ? "polite" : "off"}>{index + 1} of {banners.length}</span>
          <button type="button" aria-label="Next picture" onClick={() => step(1)}><FaChevronRight /></button>
        </div>
      )}
    </section>
  );
}

/** Three steps joined by the same line the map draws. */
function OnTheDay() {
  const [ref, seen] = useInView();
  return (
    <section className={`page home-day ${seen ? "is-seen" : ""}`} ref={ref}>
      <h2>On the day</h2>
      <ol className="home-steps">
        <li><h3>Scan the event’s QR code</h3><p>It opens the event on your phone. You can also find it by name.</p></li>
        <li><h3>Say where you want to go</h3><p>Search the venue map for a stall, food, restrooms or the exit.</p></li>
        <li><h3>Follow the line</h3><p>See the way there with step-by-step directions, then leave a comment for the next visitor.</p></li>
      </ol>
    </section>
  );
}

function Home() {
  const { role } = useAuth();
  const [events, setEvents] = useState([]);
  const [status, setStatus] = useState("loading");
  const [city, setShownCity] = useState(getCity);
  const [type, setType] = useState("");

  const load = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API_URL}/api/events${city === ALL_CITIES ? "" : `?city=${encodeURIComponent(city)}`}`);
      setEvents([...data].sort(byDate));
      setStatus("ready");
    } catch (err) {
      console.error("Failed to load events:", err);
      setStatus("error");
    }
  }, [city]);

  useEffect(() => onCityChange(() => setShownCity(getCity())), []);
  useEffect(() => {
    setStatus("loading");
    setType("");
    load();
    window.addEventListener("wahap_data_changed", load);
    return () => window.removeEventListener("wahap_data_changed", load);
  }, [load]);

  const types = useMemo(() => [...new Set(events.map((event) => normalizeType(event.type)).filter(Boolean))], [events]);
  const shown = events.filter((event) => !type || normalizeType(event.type) === type);
  const [next, ...others] = shown;
  const inCity = city === ALL_CITIES ? "" : ` in ${city}`;

  return (
    <main>
      <Hero />

      <section className="page">
        <div className="page-head">
          <h2>Coming up{inCity}</h2>
          <Link to={`/events${type ? `?type=${type}` : ""}`}>See all events</Link>
        </div>

        {types.length > 1 && (
          <div className="row home-types" role="group" aria-label="Show one type of event">
            <button type="button" className="chip" aria-pressed={!type} onClick={() => setType("")}>Everything</button>
            {types.map((value) => (
              <button key={value} type="button" className="chip" aria-pressed={type === value} onClick={() => setType(value)}>{formatTypeLabel(value)}</button>
            ))}
          </div>
        )}

        {status === "loading" && <EventCardsLoading />}
        {status === "error" && (
          <div className="empty" role="alert">
            <h3>Events could not be loaded</h3>
            <p>Check your connection, then try again.</p>
            <button type="button" className="btn is-primary" onClick={() => { setStatus("loading"); load(); }}>Try again</button>
          </div>
        )}
        {status === "ready" && !next && (
          <div className="empty">
            <h3>No events{inCity} yet</h3>
            <p>{inCity ? "Look at what is on in other cities, or check back soon." : "New events appear here as soon as they are approved."}</p>
            {inCity && <button type="button" className="btn is-primary" onClick={() => setCity(ALL_CITIES)}>Show all cities</button>}
          </div>
        )}
        {status === "ready" && next && (
          <>
            <EventCard event={next} featured />
            {others.length > 0 && <EventGrid key={type} events={others.slice(0, SHOWN - 1)} />}
          </>
        )}
      </section>

      <Banners />

      <OnTheDay />

      {role !== "admin" && (
        <section className="home-organize"><div className="home-organize-inner">
          <div>
            <h2>Running an event?</h2>
            <p>Upload your floor plan, check the map WAHAP draws from it, and publish it for your visitors.</p>
          </div>
          <Link className="btn is-primary" to={role === "organizer" ? "/organizer/create" : "/become-organizer"}>{role === "organizer" ? "Create an event" : "Become an organizer"}</Link>
        </div></section>
      )}
    </main>
  );
}

export default Home;
