const Stall = require("../models/stall");
const HttpError = require("../services/httpError");
const { findManagedEvent, findVisibleEvent } = require("../services/eventAccess");
const { STALL_TYPES } = Stall;

const MAX_NAME_LENGTH = 80;

const readPercent = (value, axis) => {
  const number = typeof value === "string" && value.trim() === "" ? NaN : Number(value);
  if (value === null || !Number.isFinite(number) || number < 0 || number > 100) {
    throw new HttpError(400, "INVALID_POSITION", `${axis} must be a number from 0 to 100.`);
  }
  return number;
};

const managedByMap = () =>
  new HttpError(409, "MAP_PUBLISHED", "This event uses a published map. Change its places in the floor plan, then publish again.");

// ✅ add marker — requireEventManager has already checked the event
exports.addStall = async (req, res) => {
  if (req.event.activeMapVersionId) throw managedByMap();
  const { name, type, x, y } = req.body;

  const cleanName = typeof name === "string" ? name.trim() : "";
  if (!cleanName || cleanName.length > MAX_NAME_LENGTH) {
    throw new HttpError(400, "INVALID_NAME", `Name must be 1 to ${MAX_NAME_LENGTH} characters.`);
  }
  if (!STALL_TYPES.includes(type)) {
    throw new HttpError(400, "INVALID_TYPE", `Type must be one of: ${STALL_TYPES.join(", ")}.`);
  }

  const stall = await Stall.create({
    eventId: String(req.event._id),
    name: cleanName,
    type,
    x: readPercent(x, "x"),
    y: readPercent(y, "y"),
  });

  res.json({ success: true, stall });
};

// ✅ get markers of event
exports.getStalls = async (req, res) => {
  const event = await findVisibleEvent(req.params.eventId, req.user);
  res.json(await Stall.find({ eventId: String(event._id), archivedAt: null }));
};

// ✅ delete stall
exports.deleteStall = async (req, res) => {
  const { stallId } = req.params;
  const stall = /^[a-f\d]{24}$/i.test(stallId) ? await Stall.findById(stallId) : null;
  if (!stall) return res.status(404).json({ success: false, error: "Stall not found", message: "Stall not found." });

  const event = await findManagedEvent(stall.eventId, req.user);
  if (event.activeMapVersionId) throw managedByMap();
  await stall.deleteOne();

  return res.json({ success: true, message: "Stall deleted successfully", stall });
};
