const express = require("express");
const router = express.Router();
const { authenticateUser } = require("../middleware/auth");
const { recordVisit, getStallFeedback } = require("../controllers/visitController");

// Must be logged in to record a visit
router.post("/record", authenticateUser, recordVisit);

// Public: view feedback
router.get("/feedback/:stallId", getStallFeedback);

module.exports = router;
