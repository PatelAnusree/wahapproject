import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import API_URL from "../config";
import {
  addHeroBanner,
  DEFAULT_HERO_BANNERS,
  deleteHeroBanner,
  fetchHeroBanners,
  moveHeroBanner,
  resetHeroBanners,
} from "../constants/heroBanners";
import "./ManagerBanners.css";

const getApiErrorMessage = (error, fallback) => {
  const serverMessage = error?.response?.data?.message || error?.response?.data?.error;
  if (serverMessage) return serverMessage;
  if (error?.code === "ERR_NETWORK") return "The server cannot be reached. Try again in a minute.";
  return fallback;
};

function ManagerBanners() {
  const [image, setImage] = useState("");
  const [alt, setAlt] = useState("");
  const [banners, setBanners] = useState(DEFAULT_HERO_BANNERS);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [serverOnline, setServerOnline] = useState(false);

  const canReset = useMemo(() => {
    if (banners.length !== DEFAULT_HERO_BANNERS.length) return true;

    return banners.some((item, idx) => {
      const fallback = DEFAULT_HERO_BANNERS[idx];
      return item.image !== fallback.image || item.alt !== fallback.alt;
    });
  }, [banners]);

  const showMessage = (text) => {
    setMessage(text);
    setTimeout(() => setMessage(""), 2200);
  };

  const checkServer = useCallback(async () => {
    try {
      await axios.get(`${API_URL}/api/banners`);
      setServerOnline(true);
      return true;
    } catch {
      setServerOnline(false);
      return false;
    }
  }, []);

  const loadBanners = useCallback(async () => {
    try {
      const apiBanners = await fetchHeroBanners();
      setBanners(apiBanners);
      setServerOnline(true);
    } catch (error) {
      console.error("Failed to load banners:", error);
      setBanners(DEFAULT_HERO_BANNERS);
      setServerOnline(false);
      setMessage(getApiErrorMessage(error, "Could not load server banners. Showing defaults."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBanners();
  }, [loadBanners]);

  const handleAdd = async (e) => {
    e.preventDefault();

    if (!image.trim()) {
      showMessage("Please add a valid image URL.");
      return;
    }

    try {
      const online = await checkServer();
      if (!online) {
        showMessage("The server cannot be reached. Try again in a minute.");
        return;
      }

      const updated = await addHeroBanner({
        image: image.trim(),
        alt: alt.trim() || "Website hero banner",
      });

      setBanners(updated);
      setImage("");
      setAlt("");
      showMessage("Banner added.");
    } catch (error) {
      console.error("Failed to add banner:", error);
      showMessage(getApiErrorMessage(error, "Failed to add banner."));
    }
  };

  const handleDelete = async (id) => {
    try {
      const updated = await deleteHeroBanner(id);
      setBanners(updated);
      showMessage("Banner removed.");
    } catch (error) {
      console.error("Failed to delete banner:", error);
      showMessage(getApiErrorMessage(error, "Failed to remove banner."));
    }
  };

  const moveItem = async (index, direction) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= banners.length) return;

    const targetId = banners[index]._id;
    const moveDirection = direction < 0 ? "up" : "down";

    try {
      const updated = await moveHeroBanner(targetId, moveDirection);
      setBanners(updated);
    } catch (error) {
      console.error("Failed to move banner:", error);
      showMessage(getApiErrorMessage(error, "Failed to reorder banner."));
    }
  };

  const handleReset = async () => {
    try {
      const updated = await resetHeroBanners();
      setBanners(updated);
      showMessage("Banners reset to default.");
    } catch (error) {
      console.error("Failed to reset banners:", error);
      showMessage(getApiErrorMessage(error, "Failed to reset banners."));
    }
  };

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>Banners</h1>
          <p>These pictures appear on the home page, below the upcoming events. Pictures for one event belong on that event.</p>
        </div>
        <button type="button" className="btn is-small" onClick={handleReset} disabled={!canReset}>Use the default banners</button>
      </div>

      {!serverOnline && !loading && <p className="notice is-error" role="alert">The server cannot be reached, so changes cannot be saved right now.</p>}

      <form className="banner-form" onSubmit={handleAdd}>
        <label className="field">
          <span>Link to the picture</span>
          <input className="input" type="url" value={image} onChange={(e) => setImage(e.target.value)} placeholder="https://" required />
        </label>
        <label className="field">
          <span>What it shows</span>
          <input className="input" value={alt} onChange={(e) => setAlt(e.target.value)} placeholder="Read aloud to people who cannot see it" />
        </label>
        <button type="submit" className="btn is-primary">Add banner</button>
      </form>

      {message && <p className="notice" role="status">{message}</p>}
      {loading && <p className="loading" role="status">Loading banners…</p>}

      {!loading && (
        <ol className="banner-list">
          {banners.map((item, idx) => (
            <li key={item._id || item.id}>
              <img src={item.image} alt={item.alt} />
              <p>{item.alt}</p>
              <div className="row">
                <button type="button" className="btn is-small" onClick={() => moveItem(idx, -1)} disabled={idx === 0 || !item._id}>Move up</button>
                <button type="button" className="btn is-small" onClick={() => moveItem(idx, 1)} disabled={idx === banners.length - 1 || !item._id}>Move down</button>
                <button type="button" className="btn is-small is-danger" onClick={() => handleDelete(item._id)} disabled={!item._id}>Remove</button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}

export default ManagerBanners;
