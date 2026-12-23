/**
 * Image storage. Uses Cloudinary when its keys are set, otherwise local disk.
 * Each storage key records its driver, so older files can still be removed after switching.
 */
const local = require("./local");
const cloudinary = require("./cloudinary");

const drivers = { local, cloudinary };

const save = (buffer, info) => (cloudinary.isConfigured() ? cloudinary : local).save(buffer, info);

/** Best effort: a leftover file must not make the main operation fail. */
const removeAll = async (storageKeys = []) => {
  for (const storageKey of storageKeys) {
    const separator = storageKey.indexOf(":");
    const driver = drivers[storageKey.slice(0, separator)];
    try {
      if (driver) await driver.remove(storageKey.slice(separator + 1));
    } catch (error) {
      console.error(`Could not remove stored image ${storageKey}:`, error.message);
    }
  }
};

module.exports = { save, removeAll, readStoredPath: local.readStoredPath };
