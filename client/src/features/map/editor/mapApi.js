import axios from "axios";
import API_URL from "../../../config";
import { authHeaders } from "../../../context/AuthContext";

const mapUrl = (eventId, path) => `${API_URL}/api/events/${eventId}/map/${path}`;
const draftOf = (response) => response.data.draft;

export const fetchDraft = (eventId) =>
  axios.get(mapUrl(eventId, "draft"), { headers: authHeaders() }).then(draftOf);

export const saveDraft = (eventId, revision, geometry) =>
  axios.put(mapUrl(eventId, "draft"), { revision, geometry }, { headers: authHeaders() }).then(draftOf);

export const fetchLiveStalls = (eventId) =>
  axios.get(`${API_URL}/api/stalls/${eventId}`, { headers: authHeaders() }).then((response) => response.data);

const post = (eventId, path, body = {}) =>
  axios.post(mapUrl(eventId, path), body, { headers: authHeaders() }).then((response) => response.data);

export const checkMap = (eventId) => post(eventId, "validate");
export const publishMap = (eventId, revision) => post(eventId, "publish", { revision });
export const restoreVersion = (eventId, version) => post(eventId, `versions/${version}/restore`).then((data) => data.draft);
export const fetchVersions = (eventId) =>
  axios.get(mapUrl(eventId, "versions"), { headers: authHeaders() }).then((response) => response.data.versions);

export const uploadPlan = (eventId, file) => {
  const data = new FormData();
  data.append("image", file);
  return axios.post(mapUrl(eventId, "image"), data, { headers: authHeaders() }).then(draftOf);
};

export const linkPlan = (eventId, url, size) =>
  axios.post(mapUrl(eventId, "image"), { url, ...size }, { headers: authHeaders() }).then(draftOf);

export const errorMessage = (error, fallback) => {
  if (error?.response?.data?.message) return error.response.data.message;
  return error?.request ? "Could not reach the server. Check your connection and try again." : fallback;
};
