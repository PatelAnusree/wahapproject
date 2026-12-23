const User = require("../models/user");

/**
 * POST /api/organizer/apply
 * Logged-in user with role "user" submits an organizer application.
 */
exports.applyForOrganizer = async (req, res) => {
  try {
    const { organizationName, description, phone, website } = req.body;

    if (!organizationName || !description) {
      return res.status(400).json({ success: false, message: "Organization name and description are required." });
    }

    if (req.user.role === "organizer") {
      return res.status(400).json({ success: false, message: "You are already an organizer." });
    }

    if (req.user.organizerStatus === "pending") {
      return res.status(400).json({ success: false, message: "Your application is already under review." });
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      {
        organizerStatus: "pending",
        organizerApplication: {
          organizationName: organizationName.trim(),
          description: description.trim(),
          phone: phone?.trim() || "",
          website: website?.trim() || "",
          appliedAt: new Date(),
        },
      },
      { new: true }
    ).select("-password");

    return res.status(200).json({
      success: true,
      message: "Application submitted. Awaiting admin review.",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        organizerStatus: user.organizerStatus,
      },
    });
  } catch (error) {
    console.error("Apply organizer error:", error);
    return res.status(500).json({ success: false, message: "Server error." });
  }
};

/**
 * GET /api/organizer/requests   (admin only)
 * Returns all users with organizerStatus = "pending"
 */
exports.getOrganizerRequests = async (req, res) => {
  try {
    const requests = await User.find({ organizerStatus: "pending" })
      .select("-password")
      .sort({ "organizerApplication.appliedAt": 1 });

    return res.status(200).json({ success: true, requests });
  } catch (error) {
    console.error("Get organizer requests error:", error);
    return res.status(500).json({ success: false, message: "Server error." });
  }
};

/**
 * PUT /api/organizer/requests/:userId/approve   (admin only)
 */
exports.approveOrganizer = async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });

    if (user.organizerStatus !== "pending") {
      return res.status(400).json({ success: false, message: "No pending application for this user." });
    }

    user.role = "organizer";
    user.organizerStatus = "approved";
    user.organizerApplication.reviewedAt = new Date();
    user.organizerApplication.reviewNote = req.body.note || "";
    await user.save();

    return res.status(200).json({ success: true, message: "Organizer approved.", user });
  } catch (error) {
    console.error("Approve organizer error:", error);
    return res.status(500).json({ success: false, message: "Server error." });
  }
};

/**
 * PUT /api/organizer/requests/:userId/reject   (admin only)
 */
exports.rejectOrganizer = async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });

    if (user.organizerStatus !== "pending") {
      return res.status(400).json({ success: false, message: "No pending application for this user." });
    }

    user.organizerStatus = "rejected";
    user.organizerApplication.reviewedAt = new Date();
    user.organizerApplication.reviewNote = req.body.note || "";
    await user.save();

    return res.status(200).json({ success: true, message: "Application rejected." });
  } catch (error) {
    console.error("Reject organizer error:", error);
    return res.status(500).json({ success: false, message: "Server error." });
  }
};
