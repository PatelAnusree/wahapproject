const mongoose = require("mongoose");

const eventSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    type: { type: String, required: true },
    city: { type: String, required: true },
    address: String,
    duration: String,
    date: String,
    endDate: String,
    ticketType: String,
    ageLimit: String,
    language: String,
    aboutEvent: String,

    eventImage: String,
    bannerImage: String,
    layoutImage: String,

    // Who created the event — ObjectId of User (organizer or admin)
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

    // Admin approval workflow
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },
    statusNote: { type: String, default: "" },

    // Files this event stored, removed with it. Set by the server only.
    imageKeys: { type: [String], select: false },

    // The published venue map. Empty until the organizer publishes one.
    activeMapVersionId: { type: mongoose.Schema.Types.ObjectId, ref: "VenueMapVersion" },
  },
  { timestamps: true }
);

eventSchema.index({ status: 1, createdAt: -1 });
eventSchema.index({ createdBy: 1, createdAt: -1 });

module.exports = mongoose.model("Event", eventSchema);
