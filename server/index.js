// Load root .env before anything reads process.env
require("dotenv").config({ path: require("path").join(__dirname, "../.env") });

const connectDB = require("./config/db");
const { createApp } = require("./app");
const { getJwtSecret } = require("./services/jwt");

// Guard: refuse to start without a strong JWT secret
try {
  getJwtSecret();
} catch (error) {
  console.error(`❌  ${error.message}`);
  process.exit(1);
}

connectDB();

const PORT = process.env.PORT || 5000;
createApp().listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
