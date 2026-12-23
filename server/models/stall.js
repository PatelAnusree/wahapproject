const mongoose = require("mongoose");

const STALL_TYPES = ["stall", "stage", "restroom", "food", "entry", "exit", "help", "game", "other"];

const stallSchema = new mongoose.Schema(
  {
    eventId: String,
    name: String,
    type: String, // checked against STALL_TYPES when a stall is added
    x: Number,
    y: Number,
    archivedAt: { type: Date, default: null }, // taken off the map; its history is kept
    mapFeatureId: String, // the map shape this stall was created from
  },
  { timestamps: true }
);

stallSchema.index({ eventId: 1 });
stallSchema.index(
  { eventId: 1, mapFeatureId: 1 },
  { unique: true, partialFilterExpression: { mapFeatureId: { $type: "string" } } }
);

module.exports = mongoose.model("Stall", stallSchema);
module.exports.STALL_TYPES = STALL_TYPES;
