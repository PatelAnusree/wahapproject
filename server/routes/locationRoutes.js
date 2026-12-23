const express = require("express");
const locationController = require("../controllers/locationController");

const router = express.Router();

// Public route to reverse geocode coordinate details
router.get("/reverse", locationController.reverseGeocode);

module.exports = router;
