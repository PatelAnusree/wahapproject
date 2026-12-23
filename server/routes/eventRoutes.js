const express = require("express");
const router = express.Router();
const upload = require("../middleware/upload");
const { authenticateUser, optionalAuth, authorizeRoles } = require("../middleware/auth");

const {
  createEvent,
  getEvents,
  getEventById,
  deleteEvent,
  updateEvent,
  getMyEvents,
  getPendingEvents,
  approveEvent,
  rejectEvent,
} = require("../controllers/eventcontroller");

// ── Public ────────────────────────────────────────────────────────────────────
router.get("/", optionalAuth, getEvents);

// ── Specific named paths MUST come before /:id wildcard ──────────────────────

// Organizer + Admin: view own events
router.get(
  "/my/events",
  authenticateUser,
  authorizeRoles("organizer", "admin"),
  getMyEvents
);

// Admin: pending event queue
router.get(
  "/admin/pending",
  authenticateUser,
  authorizeRoles("admin"),
  getPendingEvents
);

// Organizer + Admin: create event
router.post(
  "/create",
  authenticateUser,
  authorizeRoles("organizer", "admin"),
  upload.fields([
    { name: "eventImage", maxCount: 1 },
    { name: "bannerImage", maxCount: 1 },
    { name: "layoutImage", maxCount: 1 },
  ]),
  createEvent
);

// ── Wildcard /:id routes LAST ─────────────────────────────────────────────────
router.get("/:id", optionalAuth, getEventById);

// Admin: approve / reject
router.put("/:id/approve", authenticateUser, authorizeRoles("admin"), approveEvent);
router.put("/:id/reject", authenticateUser, authorizeRoles("admin"), rejectEvent);

// Organizer + Admin: edit / delete
router.put("/:id", authenticateUser, authorizeRoles("organizer", "admin"), updateEvent);
router.delete("/:id", authenticateUser, authorizeRoles("organizer", "admin"), deleteEvent);

module.exports = router;
