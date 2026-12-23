import axios from "axios";
import API_URL from "../../../config";
import { authHeaders } from "../../../context/AuthContext";
import { decodeNav } from "../nav/grid";

/** Resolves to the published map, or null when the event has none. */
export const fetchPublishedMap = async (eventId) => {
  try {
    const { data } = await axios.get(`${API_URL}/api/events/${eventId}/map`, { headers: authHeaders() });
    return { ...data.map, nav: decodeNav(data.map.nav) };
  } catch (error) {
    if (error.response?.data?.code === "MAP_NOT_PUBLISHED") return null;
    throw error;
  }
};

export const fetchFeedback = (stallId) =>
  axios.get(`${API_URL}/api/visits/feedback/${stallId}`).then((response) => response.data);

export const sendFeedback = (body) =>
  axios.post(`${API_URL}/api/visits/record`, body, { headers: authHeaders() });
