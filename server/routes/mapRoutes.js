const express = require("express");
const upload = require("../middleware/upload");
const { authenticateUser, optionalAuth } = require("../middleware/auth");
const requireEventManager = require("../middleware/requireEventManager");
const {
  getDraft, getPublishedMap, listVersions, publish, restoreVersion, saveDraft, setImage, validateDraft,
} = require("../controllers/mapController");

// Mounted at /api/events/:eventId/map
const router = express.Router({ mergeParams: true });

// Public once the event is approved
router.get("/", optionalAuth, getPublishedMap);

// Everything below is for the event's owner and admins.
// Permission is checked before any request body is read.
router.use(authenticateUser, requireEventManager());

router.get("/draft", getDraft);
router.put("/draft", express.json({ limit: "2mb" }), saveDraft);
router.post("/image", express.json(), upload.single("image"), setImage);
router.post("/validate", validateDraft);
router.post("/publish", express.json(), publish);
router.get("/versions", listVersions);
router.post("/versions/:version/restore", restoreVersion);

module.exports = router;
