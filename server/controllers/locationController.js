/**
 * locationController.js
 * Handles location coordinates reverse geocoding.
 */

exports.reverseGeocode = async (req, res) => {
  try {
    const { lat, lng } = req.query;

    if (!lat || !lng) {
      return res.status(400).json({ success: false, message: "Latitude (lat) and Longitude (lng) are required." });
    }

    // Call free OpenStreetMap Nominatim reverse geocoding service
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=10&addressdetails=1`,
      {
        headers: {
          "User-Agent": "WAHAP-Event-App-Dev",
        },
      }
    );

    if (!response.ok) {
      return res.status(500).json({ success: false, message: "Failed to fetch location details from geocoder." });
    }

    const data = await response.json();
    
    // Attempt to extract the city/town/village/suburb name
    const city =
      data.address?.city ||
      data.address?.town ||
      data.address?.village ||
      data.address?.suburb ||
      data.address?.state_district ||
      "";

    return res.status(200).json({ success: true, city });
  } catch (error) {
    console.error("Reverse geocoding error:", error);
    return res.status(500).json({ success: false, message: "Server error during reverse geocoding." });
  }
};
