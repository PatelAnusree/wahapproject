const mongoose = require("mongoose");

const STALL_TYPES = ["stall", "stage", "restroom", "food", "entry", "exit", "help", "game", "other"];

const stallSchema = new mongoose.Schema(
  {
    eventId: String,
    name: String,
    type: String, // checked against STALL_TYPES when a stall is added
    x: Number,
    y: Number,
  },
  { timestamps: true }
);

stallSchema.index({ eventId: 1 });

module.exports = mongoose.model("Stall", stallSchema);
module.exports.STALL_TYPES = STALL_TYPES;
