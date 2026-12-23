const express = require("express");
const { authenticateUser, authorizeRoles } = require("../middleware/auth");

const {
  getBanners,
  createBanner,
  deleteBanner,
  moveBanner,
  resetBanners,
} = require("../controllers/bannerController");

const router = express.Router();

// Public: read banners
router.get("/", getBanners);

// Admin only: manage banners
router.post("/", authenticateUser, authorizeRoles("admin"), createBanner);
router.delete("/:id", authenticateUser, authorizeRoles("admin"), deleteBanner);
router.patch("/:id/move", authenticateUser, authorizeRoles("admin"), moveBanner);
router.post("/reset", authenticateUser, authorizeRoles("admin"), resetBanners);

module.exports = router;
