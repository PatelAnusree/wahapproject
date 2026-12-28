export const CITIES = ["Hyderabad", "Mumbai", "Delhi", "Bangalore", "Pune", "Chennai", "Kolkata"];
export const ALL_CITIES = "All";

const STORAGE_KEY = "wahap_selected_city";
const CHANGED = "wahap_city_changed";

export const getCity = () => localStorage.getItem(STORAGE_KEY) || ALL_CITIES;

/** Remembers the city and tells every part of the page that shows it. */
export const setCity = (city) => {
  localStorage.setItem(STORAGE_KEY, city || ALL_CITIES);
  window.dispatchEvent(new Event(CHANGED));
};

export const onCityChange = (listener) => {
  window.addEventListener(CHANGED, listener);
  return () => window.removeEventListener(CHANGED, listener);
};
