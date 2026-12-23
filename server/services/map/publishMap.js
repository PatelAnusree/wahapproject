const Event = require("../../models/event");
const Stall = require("../../models/stall");
const VenueMapDraft = require("../../models/venueMapDraft");
const VenueMapVersion = require("../../models/venueMapVersion");
const HttpError = require("../httpError");
const { cleanFeatures } = require("./draftGeometry");
const { shapeCenter } = require("./geometry");
const validateMap = require("./validateMap");

const conflict = () =>
  new HttpError(409, "DRAFT_CONFLICT", "Someone else changed this map. Reload to see the latest version.");

/** The draft's shapes with links to deleted stalls removed. */
const currentGeometry = async (draft) => {
  const geometry = draft.toObject().geometry;
  const stalls = await Stall.find({ eventId: String(draft.eventId) }).select("_id").lean();
  return { ...geometry, features: cleanFeatures(geometry.features, stalls.map(({ _id }) => _id)) };
};

const checkDraft = async (draft) => validateMap(await currentGeometry(draft));

/** Give every place a stall record. Safe to repeat: a new place is found again by its shape id. */
const linkStalls = async (eventId, { features, width, height }) => {
  const percent = (value, size) => Math.round(Math.min(Math.max(value / size, 0), 1) * 10000) / 100;
  return Promise.all(
    features.map(async (feature) => {
      if (feature.kind !== "place") return feature;
      const [x, y] = shapeCenter(feature.shape);
      const details = {
        name: feature.label.trim(), type: feature.placeType, x: percent(x, width), y: percent(y, height), archivedAt: null,
      };
      if (feature.stallId) {
        await Stall.updateOne({ _id: feature.stallId, eventId }, { $set: details });
        return feature;
      }
      const stall = await Stall.findOneAndUpdate(
        { eventId, mapFeatureId: feature.id },
        { $set: details },
        { upsert: true, returnDocument: "after" }
      );
      return { ...feature, stallId: String(stall._id) };
    })
  );
};

/**
 * Publish the draft the user was looking at (`revision`). The event switches to the new
 * version in the last step, so a failure part-way leaves the previous map in place.
 */
const publishDraft = async (draft, revision, userId) => {
  if (draft.revision !== revision) throw conflict();
  const { eventId } = draft;
  const checked = await currentGeometry(draft);
  const first = validateMap(checked);
  if (first.errors.length) return { errors: first.errors, warnings: first.warnings };

  const geometry = { ...checked, features: await linkStalls(String(eventId), checked) };
  const stallIds = new Map(geometry.features.map(({ id, stallId }) => [id, stallId]));
  const { cells, access, ...grid } = first.grid;

  const saved = await VenueMapDraft.findOneAndUpdate(
    { eventId, revision },
    { $set: { "geometry.features": geometry.features, updatedBy: userId }, $inc: { revision: 1 } },
    { returnDocument: "after" }
  );
  if (!saved) throw conflict();

  const last = await VenueMapVersion.findOne({ eventId }).sort({ version: -1 }).select("version").lean();
  let version;
  try {
    version = await VenueMapVersion.create({
      eventId,
      version: (last?.version || 0) + 1,
      source: draft.toObject().source,
      geometry,
      nav: {
        ...grid,
        cells: Buffer.from(cells),
        access: access.map((entry) => ({ ...entry, stallId: stallIds.get(entry.featureId) })),
      },
      publishedBy: userId,
    });
  } catch (error) {
    if (error.code === 11000) throw conflict();
    throw error;
  }
  await Event.updateOne({ _id: eventId }, { $set: { activeMapVersionId: version._id } });

  // Places no longer on the map leave the public list. Their reviews and visits are kept.
  await Stall.updateMany(
    { eventId: String(eventId), _id: { $nin: [...stallIds.values()].filter(Boolean) }, archivedAt: null },
    { $set: { archivedAt: new Date() } }
  );
  return { version, draft: saved, errors: [], warnings: first.warnings };
};

module.exports = { checkDraft, publishDraft };
