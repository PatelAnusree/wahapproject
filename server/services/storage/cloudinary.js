const FOLDER = "wahap";

const isConfigured = () =>
  Boolean(
    process.env.CLOUDINARY_URL ||
      (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET)
  );

const client = () => {
  const { v2 } = require("cloudinary");
  // With CLOUDINARY_URL set, the SDK configures itself.
  if (process.env.CLOUDINARY_URL) {
    v2.config({ secure: true });
  } else {
    v2.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      secure: true,
    });
  }
  return v2;
};

module.exports = {
  name: "cloudinary",
  isConfigured,

  save(buffer) {
    return new Promise((resolve, reject) => {
      const stream = client().uploader.upload_stream(
        { folder: FOLDER, resource_type: "image" },
        (error, result) => {
          if (error) return reject(new Error(`Cloudinary upload failed: ${error.message}`));
          return resolve({ url: result.secure_url, storageKey: `cloudinary:${result.public_id}` });
        }
      );
      stream.end(buffer);
    });
  },

  async remove(publicId) {
    await client().uploader.destroy(publicId, { resource_type: "image" });
  },
};
