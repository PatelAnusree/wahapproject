const mongoose = require("mongoose");
const Event = require("../models/event");
const HttpError = require("./httpError");

/** createdBy may be an ObjectId or a populated user. */
const ownerId = (event) => String(event.createdBy?._id || event.createdBy || "");

/** Admins manage every event; organizers manage only their own. */
const canManageEvent = (user, event) =>
  Boolean(user) &&
  (user.role === "admin" || (user.role === "organizer" && ownerId(event) === String(user._id)));

/**
 * Events created before the approval workflow have no stored status and count as approved.
 * Mongoose fills in the "pending" default when it loads them, hence the $isDefault check.
 */
const isPublicEvent = (event) =>
  !event.status || event.status === "approved" || event.$isDefault("status");

const findEventOr404 = async (eventId, populate) => {
  const notFound = new HttpError(404, "EVENT_NOT_FOUND", "Event not found.");
  if (typeof eventId !== "string" || !mongoose.isValidObjectId(eventId)) throw notFound;
  const query = Event.findById(eventId);
  if (populate) query.populate("createdBy", populate);
  const event = await query;
  if (!event) throw notFound;
  return event;
};

/** Load an event the user may see. Hidden events look the same as missing ones. */
const findVisibleEvent = async (eventId, user, populate) => {
  const event = await findEventOr404(eventId, populate);
  if (!isPublicEvent(event) && !canManageEvent(user, event)) {
    throw new HttpError(404, "EVENT_NOT_FOUND", "Event not found.");
  }
  return event;
};

const findManagedEvent = async (eventId, user) => {
  const event = await findEventOr404(eventId);
  if (!canManageEvent(user, event)) {
    throw new HttpError(403, "NOT_EVENT_MANAGER", "Not authorized to manage this event.");
  }
  return event;
};

module.exports = { canManageEvent, isPublicEvent, findVisibleEvent, findManagedEvent };
