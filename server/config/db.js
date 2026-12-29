const connect = require("./connect");
const seedDB = require("./seed");
const { refreshSampleImages } = require("./refreshSampleImages");
const fs = require("fs");
const path = require("path");

// Load root .env
const rootEnvPath = path.join(__dirname, "../../.env");
if (fs.existsSync(rootEnvPath)) {
  require("dotenv").config({ path: rootEnvPath });
  console.log("📋 Loaded configuration from root .env");
} else {
  console.log("⚠️  Root .env file not found");
}

const connectDB = async () => {
  try {
    const mongoURI = process.env.MONGODB_URI;

    if (!mongoURI) {
      throw new Error("MONGODB_URI is not set. Make sure .env.development exists or set MONGODB_URI environment variable.");
    }

    await connect(mongoURI);
    console.log("✅ MongoDB Connected");
    await seedDB();
    await refreshSampleImages().catch((error) => console.warn("Sample pictures were not updated:", error.message));
  } catch (error) {
    console.error("❌ DB connection failed:", error.message);
    process.exit(1);
  }
};

module.exports = connectDB;