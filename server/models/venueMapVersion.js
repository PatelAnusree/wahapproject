const mongoose = require("mongoose");

/** A published map. Never edited after creation; Event.activeMapVersionId selects the current one. */
const venueMapVersionSchema = new mongoose.Schema(
  {
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true },
    version: { type: Number, required: true },
    source: { type: mongoose.Schema.Types.Mixed, default: null },
    geometry: { type: mongoose.Schema.Types.Mixed, required: true },
    nav: {
      cols: Number,
      rows: Number,
      cellSize: Number,
      clearance: Number,
      movement: Number,
      builderVersion: Number,
      cells: Buffer, // one byte per cell
      access: { type: [mongoose.Schema.Types.Mixed], default: [] },
    },
    publishedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: { createdAt: "publishedAt", updatedAt: false } }
);

venueMapVersionSchema.index({ eventId: 1, version: 1 }, { unique: true });

module.exports = mongoose.model("VenueMapVersion", venueMapVersionSchema);
