const Event = require("../models/event");
const Stall = require("../models/stall");
const VenueMapDraft = require("../models/venueMapDraft");
const VenueMapVersion = require("../models/venueMapVersion");
const { findVisibleEvent } = require("../services/eventAccess");
const { checkDraft, publishDraft } = require("../services/map/publishMap");
const { buildMarkerMap } = require("../services/map/markerMap");
const HttpError = require("../services/httpError");
const storage = require("../services/storage");
const { LAYOUT_TYPES, detectMime, inspectImage, readDimensions } = require("../services/imageFile");
const { cleanFeatures, cleanMetersPerUnit, cleanNav } = require("../services/map/draftGeometry");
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
exports.saveDraft = async (req, res) => {
  const { revision, geometry } = req.body || {};
  if (!Number.isInteger(revision) || !geometry || typeof geometry !== "object") {
    throw new HttpError(400, "INVALID_DRAFT", "Revision and geometry are required.");
  }

  const stalls = await Stall.find({ eventId: String(req.event._id) }).select("_id").lean();
  const features = cleanFeatures(geometry.features, stalls.map(({ _id }) => _id));
  const metersPerUnit = cleanMetersPerUnit(geometry.metersPerUnit);

  // With a floor plan, the map's proportions come from the image and cannot be set here.
  const current = await findOrCreateDraft(req.event, req.user._id);
  const { width, height } = current.source ? current.geometry : toMapSize(geometry.width, geometry.height);

  const draft = await VenueMapDraft.findOneAndUpdate(
    { eventId: req.event._id, revision, "source.url": current.source?.url ?? null },
    {
      $set: {
        "geometry.width": width,
        "geometry.height": height,
        "geometry.metersPerUnit": metersPerUnit,
        "geometry.nav": cleanNav(geometry.nav),
        "geometry.features": features,
        updatedBy: req.user._id,
      },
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

const publicNav = ({ cells, ...nav }) => ({ ...nav, cells: Buffer.from(cells.buffer || cells).toString("base64") });

// GET /api/events/:eventId/map
exports.getPublishedMap = async (req, res) => {
  const event = await findVisibleEvent(req.params.eventId, req.user);
  const version =
    event.activeMapVersionId && (await VenueMapVersion.findById(event.activeMapVersionId).select("version").lean());
  if (!version) {
    // Events made with the older marker editor get a map drawn from their markers.
    const map = buildMarkerMap(await Stall.find({ eventId: String(event._id), archivedAt: null }).lean());
    if (!map) throw new HttpError(404, "MAP_NOT_PUBLISHED", "This event has no published map yet.");
    res.set("Cache-Control", "private, no-cache");
    return res.json({ success: true, map: { version: 0, fromMarkers: true, geometry: map.geometry, nav: publicNav(map.nav) } });
  }

  // A version never changes, so its id is enough to know whether the browser's copy is current.
  res.set({ ETag: `"map-${version._id}"`, "Cache-Control": "private, no-cache" });
  if (req.fresh) return res.status(304).end();

  const map = await VenueMapVersion.findById(version._id).select("version geometry nav publishedAt").lean();
  return res.json({
    success: true,
    map: { version: map.version, publishedAt: map.publishedAt, geometry: map.geometry, nav: publicNav(map.nav) },
  });
};

// POST /api/events/:eventId/map/validate
exports.validateDraft = async (req, res) => {
  const { errors, warnings, grid } = await checkDraft(await findOrCreateDraft(req.event, req.user._id));
  res.json({ success: true, errors, warnings, nav: publicNav({ ...grid, cells: Buffer.from(grid.cells) }) });
};

// POST /api/events/:eventId/map/publish
exports.publish = async (req, res) => {
  const draft = await findOrCreateDraft(req.event, req.user._id);
  const { version, draft: saved, errors, warnings } = await publishDraft(draft, req.body?.revision, req.user._id);
  if (errors.length) {
    return res.status(422).json({
      success: false, code: "MAP_INVALID", message: "Fix the problems on this map before publishing.", errors, warnings,
    });
  }
  return res.status(201).json({ success: true, version: version.version, warnings, draft: saved });
};

// GET /api/events/:eventId/map/versions
exports.listVersions = async (req, res) => {
  const versions = await VenueMapVersion.find({ eventId: req.event._id })
    .select("version publishedAt publishedBy")
    .populate("publishedBy", "name")
    .sort({ version: -1 })
    .limit(50)
    .lean();
  const active = String(req.event.activeMapVersionId || "");
  res.json({
    success: true,
    versions: versions.map(({ _id, version, publishedAt, publishedBy }) => ({
      version, publishedAt, publishedBy: publishedBy?.name || "Unknown", active: String(_id) === active,
    })),
  });
};

// POST /api/events/:eventId/map/versions/:version/restore - copies it into the draft; visitors see no change
exports.restoreVersion = async (req, res) => {
  const number = Number(req.params.version);
  const old = Number.isInteger(number) && (await VenueMapVersion.findOne({ eventId: req.event._id, version: number }).lean());
  if (!old) throw new HttpError(404, "VERSION_NOT_FOUND", "That version does not exist.");
  await findOrCreateDraft(req.event, req.user._id);
  const draft = await VenueMapDraft.findOneAndUpdate(
    { eventId: req.event._id },
    { $set: { source: old.source, geometry: old.geometry, updatedBy: req.user._id }, $inc: { revision: 1 } },
    { returnDocument: "after" }
  );
  res.json({ success: true, draft });
};
