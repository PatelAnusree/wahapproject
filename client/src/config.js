// Set REACT_APP_API_URL when building for production; check-env.js makes sure of it on Render.
const API_URL = (process.env.REACT_APP_API_URL || "http://localhost:5000").replace(/\/+$/, "");

// For real Google Login to work, you MUST replace this with your own Client ID 
// from Google Cloud Console: console.cloud.google.com
export const GOOGLE_CLIENT_ID = "YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com";

export default API_URL;
