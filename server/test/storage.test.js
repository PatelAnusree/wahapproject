const test = require("node:test");
const assert = require("node:assert/strict");
const { v2 } = require("cloudinary");
const storage = require("../services/storage");

// Replaces Cloudinary's network calls; no account is contacted.
test("Cloudinary is used when its keys are set", async (t) => {
  const keys = { CLOUDINARY_CLOUD_NAME: "c", CLOUDINARY_API_KEY: "k", CLOUDINARY_API_SECRET: "s" };
  Object.assign(process.env, keys);
  t.after(() => Object.keys(keys).forEach((key) => delete process.env[key]));

  let sent;
  t.mock.method(v2.uploader, "upload_stream", (_options, done) => ({
    end: (buffer) => {
      sent = buffer;
      done(null, { secure_url: "https://res.example/x.png", public_id: "wahap/x" });
    },
  }));
  const destroy = t.mock.method(v2.uploader, "destroy", async () => ({ result: "ok" }));

  const saved = await storage.save(Buffer.from("abc"), { extension: "png" });
  assert.equal(String(sent), "abc");
  assert.deepEqual(saved, { url: "https://res.example/x.png", storageKey: "cloudinary:wahap/x" });

  await storage.removeAll([saved.storageKey]);
  assert.equal(destroy.mock.calls[0].arguments[0], "wahap/x");
});
