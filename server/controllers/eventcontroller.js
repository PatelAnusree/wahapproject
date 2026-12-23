const Event = require("../models/event");
const Stall = require("../models/stall");
const Visit = require("../models/Visit");
const VenueMapDraft = require("../models/venueMapDraft");
const VenueMapVersion = require("../models/venueMapVersion");
const HttpError = require("../services/httpError");
const storage = require("../services/storage");
const { PHOTO_TYPES, LAYOUT_TYPES, inspectImage } = require("../services/imageFile");
const { findManagedEvent, findVisibleEvent } = require("../services/eventAccess");
const { toText, isHttpUrl, escapeRegex } = require("../services/validate");

// The only fields a client may set. Ownership, approval status and stored files are set by the server.
const EDITABLE_FIELDS = [
  "name", "type", "city", "address", "duration", "date", "endDate",
  "ticketType", "ageLimit", "language", "aboutEvent",
];
const REQUIRED_FIELDS = ["name", "type", "city"];

const pickEditableFields = (body = {}) => {
  const fields = {};
  for (const key of EDITABLE_FIELDS) {
    const value = toText(body[key]);
    if (value !== undefined) fields[key] = value;
  }
  if (fields.type !== undefined) fields.type = fields.type.toLowerCase().trim();
  if (fields.city !== undefined) fields.city = fields.city.trim();
  return fields;
};

const IMAGE_FIELDS = {
  eventImage: { types: PHOTO_TYPES, placeholder: "uploads/placeholder_event.jpg" },
  bannerImage: { types: PHOTO_TYPES, placeholder: "uploads/placeholder_banner.jpg" },
  layoutImage: { types: LAYOUT_TYPES, placeholder: "uploads/placeholder_layout.jpg" },
};

/** Check every image before storing any of them. */
const planImages = (req) =>
  Object.entries(IMAGE_FIELDS).map(([field, { types, placeholder }]) => {
    const link = req.body[`${field}Url`];
    if (link) {
      if (!isHttpUrl(link)) throw new HttpError(400, "INVALID_IMAGE_URL", "Image links must start with http:// or https://.");
      return { field, url: link };
    }
    const file = req.files?.[field]?.[0];
    if (!file) return { field, url: placeholder };
    return { field, buffer: file.buffer, info: inspectImage(file.buffer, types) };
  });

// ─── CREATE EVENT ─────────────────────────────────────────────────────────────
exports.createEvent = async (req, res) => {
  const fields = pickEditableFields(req.body);
  if (REQUIRED_FIELDS.some((key) => !fields[key]?.trim())) {
    return res.status(400).json({ success: false, message: "Name, type, and city are required." });
  }

  const plan = planImages(req);
  const images = {};
  const imageKeys = [];

  // Admin events are auto-approved; organizer events start as pending
  const isAdmin = req.user.role === "admin";

  let newEvent;
  try {
    for (const { field, url, buffer, info } of plan) {
      if (buffer) {
        const saved = await storage.save(buffer, info);
        imageKeys.push(saved.storageKey);
        images[field] = saved.url;
      } else {
        images[field] = url;
      }
    }

    newEvent = await Event.create({
      ...fields,
      ...images,
      imageKeys,
      createdBy: req.user._id,
      status: isAdmin ? "approved" : "pending",
    });
  } catch (error) {
    await storage.removeAll(imageKeys);
    throw error;
  }

  const event = newEvent.toObject();
  delete event.imageKeys;

  return res.status(201).json({
    success: true,
    message: isAdmin ? "Event created and published." : "Event submitted for admin review.",
    event,
  });
};

// ─── GET ALL EVENTS (public — only approved events for public listing) ────────
exports.getEvents = async (req, res) => {
  try {
    const isAdmin = req.user?.role === "admin";
    const city = toText(req.query.city)?.trim();
    const type = toText(req.query.type)?.toLowerCase().trim();
    const query = toText(req.query.query)?.trim();

    const conditions = [];

    // Admins can pass ?all=true to see all statuses (for dashboard)
    if (req.query.all === "true") {
      if (!isAdmin) {
        return res.status(403).json({ success: false, message: "Only admins can list unapproved events." });
      }
    } else {
      // Treat missing/null status as approved for backwards compatibility
      // with events seeded before the status field was added
      conditions.push({ $or: [{ status: "approved" }, { status: null }] });
    }

    if (city && city !== "All" && city !== "All Cities") conditions.push({ city });
    if (type) conditions.push({ type });
    if (query) {
      const pattern = { $regex: escapeRegex(query), $options: "i" };
      conditions.push({ $or: ["name", "type", "aboutEvent", "address"].map((field) => ({ [field]: pattern })) });
    }

    const events = await Event.find(conditions.length ? { $and: conditions } : {})
      .populate("createdBy", isAdmin ? "name email" : "name")
      .sort({ createdAt: -1 });

    // The admin dashboard lists past events too
    if (req.query.all === "true") return res.json(events);

    // Filter expired events
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const activeEvents = events.filter((event) => {
      if (!event.date && !event.endDate) return true;
      const eventDateStr = event.endDate || event.date;
      if (!eventDateStr) return true;
      try {
        const eventDate = new Date(eventDateStr);
        if (isNaN(eventDate.getTime())) return true;
        eventDate.setHours(23, 59, 59, 999);
        return eventDate >= today;
      } catch {
        return true;
      }
    });

    return res.json(activeEvents);
  } catch (error) {
    console.error("GET EVENTS ERROR:", error);
    return res.status(500).json({ error: error.message });
  }
};

// ─── GET MY EVENTS (organizer dashboard) ─────────────────────────────────────
exports.getMyEvents = async (req, res) => {
  try {
    const events = await Event.find({ createdBy: req.user._id }).sort({ createdAt: -1 });
    return res.json(events);
  } catch (error) {
    console.error("GET MY EVENTS ERROR:", error);
    return res.status(500).json({ error: error.message });
  }
};

// ─── GET PENDING EVENTS (admin review queue) ──────────────────────────────────
exports.getPendingEvents = async (req, res) => {
  try {
    const events = await Event.find({ status: "pending" })
      .populate("createdBy", "name email")
      .sort({ createdAt: -1 });
    return res.json(events);
  } catch (error) {
    console.error("GET PENDING EVENTS ERROR:", error);
    return res.status(500).json({ error: error.message });
  }
};

// ─── APPROVE EVENT (admin only) ───────────────────────────────────────────────
exports.approveEvent = async (req, res) => {
  try {
    const event = await Event.findByIdAndUpdate(
      req.params.id,
      { status: "approved", statusNote: "" },
      { new: true }
    );
    if (!event) return res.status(404).json({ message: "Event not found." });
    return res.json({ success: true, message: "Event approved.", event });
  } catch (error) {
    console.error("APPROVE EVENT ERROR:", error);
    return res.status(500).json({ error: error.message });
  }
};

// ─── REJECT EVENT (admin only) ────────────────────────────────────────────────
exports.rejectEvent = async (req, res) => {
  try {
    const { note } = req.body;
    const event = await Event.findByIdAndUpdate(
      req.params.id,
      { status: "rejected", statusNote: note || "" },
      { new: true }
    );
    if (!event) return res.status(404).json({ message: "Event not found." });
    return res.json({ success: true, message: "Event rejected.", event });
  } catch (error) {
    console.error("REJECT EVENT ERROR:", error);
    return res.status(500).json({ error: error.message });
  }
};

// ─── GET SINGLE EVENT (public once approved; owner and admin always) ──────────
exports.getEventById = async (req, res) => {
  const event = await findVisibleEvent(
    req.params.id,
    req.user,
    req.user?.role === "admin" ? "name email" : "name"
  );
  return res.json(event);
};

// ─── DELETE EVENT ─────────────────────────────────────────────────────────────
exports.deleteEvent = async (req, res) => {
  const event = await findManagedEvent(req.params.id, req.user);
  const { imageKeys } = await Event.findById(event._id).select("imageKeys").lean();

  // The event goes last, so a failure part-way can be retried.
  await Promise.all([
    Stall.deleteMany({ eventId: String(event._id) }),
    Visit.deleteMany({ eventId: event._id }),
    VenueMapDraft.deleteOne({ eventId: event._id }),
    VenueMapVersion.deleteMany({ eventId: event._id }),
  ]);
  await event.deleteOne();
  await storage.removeAll(imageKeys);

  return res.json({ success: true, message: "Event deleted." });
};

// ─── UPDATE EVENT ─────────────────────────────────────────────────────────────
exports.updateEvent = async (req, res) => {
  const event = await findManagedEvent(req.params.id, req.user);

  // The edit forms send the whole event back; everything but the editable fields is ignored.
  const updates = pickEditableFields(req.body);
  if (REQUIRED_FIELDS.some((key) => updates[key] !== undefined && !updates[key].trim())) {
    return res.status(400).json({ success: false, message: "Name, type, and city cannot be empty." });
  }

  // When organizer edits, reset to pending for re-review
  if (req.user.role !== "admin") updates.status = "pending";

  const updated = await Event.findByIdAndUpdate(event._id, { $set: updates }, { returnDocument: "after" });
  return res.json({ success: true, event: updated });
};
