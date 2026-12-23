const express = require("express");
const upload = require("../middleware/upload");
const { authenticateUser } = require("../middleware/auth");
const requireEventManager = require("../middleware/requireEventManager");
const { getDraft, saveDraft, setImage } = require("../controllers/mapController");

// Mounted at /api/events/:eventId/map
const router = express.Router({ mergeParams: true });

// Permission is checked before any request body is read.
router.use(authenticateUser, requireEventManager());

router.get("/draft", getDraft);
router.put("/draft", express.json({ limit: "2mb" }), saveDraft);
router.post("/image", express.json(), upload.single("image"), setImage);

module.exports = router;
