const mongoose = require("mongoose");

/** The organizer's working copy of a venue map. See MAP_ENHANCEMENT_PLAN.md, sections 5.2 and 8. */
const venueMapDraftSchema = new mongoose.Schema(
  {
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true, unique: true },
    revision: { type: Number, default: 1 },
    source: {
      type: new mongoose.Schema(
        {
          url: { type: String, required: true },
          // Original pixels. Null for a linked image until the editor has measured it.
          width: { type: Number, default: null },
          height: { type: Number, default: null },
          mimeType: { type: String, default: "" },
        },
        { _id: false }
      ),
      default: null,
    },
    geometry: {
      schemaVersion: { type: Number, default: 1 },
      width: { type: Number, default: 1000 },
      height: { type: Number, default: 1000 },
      metersPerUnit: { type: Number, default: null },
      nav: {
        cellSize: { type: Number, default: 5 },
        clearance: { type: Number, default: 4 },
        movement: { type: Number, default: 4 },
      },
      features: { type: [mongoose.Schema.Types.Mixed], default: [] },
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("VenueMapDraft", venueMapDraftSchema);
