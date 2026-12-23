// Load root .env before anything reads process.env
require("dotenv").config({ path: require("path").join(__dirname, "../.env") });

const connectDB = require("./config/db");
const { createApp } = require("./app");
const { getJwtSecret } = require("./services/jwt");
const { deploymentWarnings } = require("./config/deployCheck");

// Guard: refuse to start without a strong JWT secret
try {
  getJwtSecret();
} catch (error) {
  console.error(`❌  ${error.message}`);
  process.exit(1);
}

if (process.env.RENDER) deploymentWarnings(process.env).forEach((warning) => console.warn(`⚠️  ${warning}`));

connectDB();

const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || "0.0.0.0"; // reachable from outside, as hosts such as Render require
createApp().listen(PORT, HOST, () => console.log(`🚀 Server running on port ${PORT}`));
