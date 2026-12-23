const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, unique: true, sparse: true, trim: true },
    password: { type: String, required: true },
    // Tokens issued before this moment are rejected
    passwordChangedAt: { type: Date },
    role: {
      type: String,
      enum: ["user", "organizer", "admin"],
      default: "user",
    },
    profileImage: { type: String, default: "" },
    city: { type: String, default: "" },
    // Organizer application details
    organizerStatus: {
      type: String,
      enum: ["none", "pending", "approved", "rejected"],
      default: "none",
    },
    organizerApplication: {
      organizationName: { type: String, default: "" },
      description: { type: String, default: "" },
      phone: { type: String, default: "" },
      website: { type: String, default: "" },
      appliedAt: { type: Date },
      reviewedAt: { type: Date },
      reviewNote: { type: String, default: "" },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);
