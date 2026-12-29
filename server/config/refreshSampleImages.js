/**
 * Gives the sample events better pictures. An event is changed only while it still has the
 * exact picture it was created with, so pictures chosen by organizers are never replaced.
 */
const Event = require("../models/event");

const photo = (id) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1200&q=75`;
const BETTER = [
  { name: "Ciencia College Fest", old: "photo-1501281668745-f7f57925c3b4", image: photo("1514525253161-7a46d19cd819") },
  { name: "Open Mic Madness", old: "photo-1572177191856-3cde618dee1f", image: photo("1475721027785-f74eccf877e2") },
];

const refreshSampleImages = async () => {
  for (const { name, old, image } of BETTER) {
    await Event.updateMany({ name, eventImage: { $regex: old } }, { $set: { eventImage: image } });
  }
};

module.exports = { refreshSampleImages, BETTER };
