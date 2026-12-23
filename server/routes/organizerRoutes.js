const express = require("express");
const { authenticateUser, authorizeRoles } = require("../middleware/auth");
const organizerController = require("../controllers/organizerController");

const router = express.Router();

// Any logged-in user can apply
router.post("/apply", authenticateUser, organizerController.applyForOrganizer);

// Admin only
router.get("/requests", authenticateUser, authorizeRoles("admin"), organizerController.getOrganizerRequests);
router.put("/requests/:userId/approve", authenticateUser, authorizeRoles("admin"), organizerController.approveOrganizer);
router.put("/requests/:userId/reject", authenticateUser, authorizeRoles("admin"), organizerController.rejectOrganizer);

module.exports = router;
