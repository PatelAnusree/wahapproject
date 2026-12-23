const Event = require("../models/event");
const VenueMapDraft = require("../models/venueMapDraft");
const HttpError = require("../services/httpError");
const storage = require("../services/storage");
const { LAYOUT_TYPES, detectMime, inspectImage, readDimensions } = require("../services/imageFile");
const { toMapSize } = require("../services/map/mapSize");
const { isHttpUrl } = require("../services/validate");

/** Use the layout chosen when the event was created as the first tracing image. */
const initialDraft = async (event) => {
  const layout = event.layoutImage || "";
  if (isHttpUrl(layout)) return { source: { url: layout } };
  if (!layout || layout.includes("placeholder")) return {};

  const buffer = await storage.readStoredPath(layout);
  if (!buffer) return {};
  try {
    const size = readDimensions(buffer);
    return {
      source: { url: layout.replace(/\\/g, "/"), ...size, mimeType: detectMime(buffer) || "" },
      geometry: toMapSize(size.width, size.height),
    };
  } catch {
    return {}; // Unusable old upload: start from a blank map.
  }
};

const findOrCreateDraft = async (event, userId) => {
  const existing = await VenueMapDraft.findOne({ eventId: event._id });
  if (existing) return existing;
  try {
    return await VenueMapDraft.create({ eventId: event._id, updatedBy: userId, ...(await initialDraft(event)) });
  } catch (error) {
    if (error.code !== 11000) throw error;
    return VenueMapDraft.findOne({ eventId: event._id }); // Another request created it first.
  }
};

// GET /api/events/:eventId/map/draft
exports.getDraft = async (req, res) => {
  const draft = await findOrCreateDraft(req.event, req.user._id);
  res.json({ success: true, draft });
};

// PUT /api/events/:eventId/map/draft
// Phase 2 saves map proportions only. Drawing shapes arrives in Phase 3.
exports.saveDraft = async (req, res) => {
  const { revision, geometry } = req.body || {};
  if (!Number.isInteger(revision) || !geometry || typeof geometry !== "object") {
    throw new HttpError(400, "INVALID_DRAFT", "Revision and geometry are required.");
  }
  if (geometry.features !== undefined && !(Array.isArray(geometry.features) && geometry.features.length === 0)) {
    throw new HttpError(422, "FEATURES_UNSUPPORTED", "Saving map shapes is not supported yet.");
  }

  const size = toMapSize(geometry.width, geometry.height);
  const current = await findOrCreateDraft(req.event, req.user._id);
  if (current.source) {
    throw new HttpError(409, "SIZE_FROM_IMAGE", "This map takes its proportions from the floor plan image.");
  }

  const draft = await VenueMapDraft.findOneAndUpdate(
    { eventId: req.event._id, revision, source: null },
    {
      $set: { "geometry.width": size.width, "geometry.height": size.height, updatedBy: req.user._id },
      $inc: { revision: 1 },
    },
    { returnDocument: "after" }
  );
  if (!draft) {
    throw new HttpError(409, "DRAFT_CONFLICT", "Someone else changed this map. Reload to see the latest version.");
  }
  res.json({ success: true, draft });
};

/** An uploaded file, or a link whose size the editor measured in the browser. */
const readImageInput = async (req) => {
  if (req.file) {
    const info = inspectImage(req.file.buffer, LAYOUT_TYPES);
    const size = readDimensions(req.file.buffer);
    const mapSize = toMapSize(size.width, size.height); // Reject unusable plans before storing them.
    const saved = await storage.save(req.file.buffer, info);
    return { source: { url: saved.url, ...size, mimeType: info.mimeType }, mapSize, storageKey: saved.storageKey };
  }
  const { url, width, height } = req.body || {};
  if (!isHttpUrl(url)) {
    throw new HttpError(400, "IMAGE_REQUIRED", "Upload an image file or give an http(s) image link.");
  }
  const mapSize = toMapSize(width, height);
  return { source: { url, width: Number(width), height: Number(height), mimeType: "" }, mapSize };
};

// POST /api/events/:eventId/map/image
exports.setImage = async (req, res) => {
  const { source, mapSize, storageKey } = await readImageInput(req);
  try {
    await findOrCreateDraft(req.event, req.user._id);
    const draft = await VenueMapDraft.findOneAndUpdate(
      { eventId: req.event._id },
      {
        $set: {
          source,
          "geometry.width": mapSize.width,
          "geometry.height": mapSize.height,
          updatedBy: req.user._id,
        },
        $inc: { revision: 1 },
      },
      { returnDocument: "after" }
    );
    await Event.updateOne(
      { _id: req.event._id },
      { $set: { layoutImage: source.url }, ...(storageKey ? { $push: { imageKeys: storageKey } } : {}) }
    );
    res.json({ success: true, draft });
  } catch (error) {
    if (storageKey) await storage.removeAll([storageKey]);
    throw error;
  }
};
