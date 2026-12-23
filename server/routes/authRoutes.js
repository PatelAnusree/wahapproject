const express = require("express");
const authController = require("../controllers/authController");
const { authenticateUser, authorizeRoles } = require("../middleware/auth");

const router = express.Router();

// Public routes
router.post("/signup", authController.signup);
router.post("/signup/verify", authController.verifySignupOtp);
router.post("/signin", authController.signin);

// Protected routes
router.get("/me", authenticateUser, authController.getMe);
router.put("/profile", authenticateUser, authController.updateProfile);

// Admin only
router.get("/users", authenticateUser, authorizeRoles("admin"), authController.getAllUsers);

module.exports = router;
