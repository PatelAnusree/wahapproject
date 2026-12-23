const express = require("express");
const router = express.Router();
const { authenticateUser, optionalAuth, authorizeRoles } = require("../middleware/auth");
const requireEventManager = require("../middleware/requireEventManager");

const { addStall, getStalls, deleteStall } = require("../controllers/stallController");

// Public for approved events; managers can also see their unapproved ones
router.get("/:eventId", optionalAuth, getStalls);

// Event owner or admin: manage stalls
router.post(
  "/add",
  authenticateUser,
  authorizeRoles("organizer", "admin"),
  requireEventManager((req) => req.body?.eventId),
  addStall
);
router.delete("/delete/:stallId", authenticateUser, authorizeRoles("organizer", "admin"), deleteStall);

module.exports = router;
