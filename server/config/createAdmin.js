/**
 * Creates the first admin account from ADMIN_EMAIL and ADMIN_PASSWORD in the root .env.
 * There is no default password, and an existing account is never changed.
 *
 *   npm run admin:create
 *
 * To change an existing admin's password, use: npm run admin:reset-password
 */

require("dotenv").config({ path: require("path").join(__dirname, "../../.env"), quiet: true });
const mongoose = require("mongoose");
const { createAdminFromEnv } = require("../services/adminAccounts");

const run = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
    if (!mongoUri) throw new Error("MONGODB_URI not set. Check your root .env file.");

    await mongoose.connect(mongoUri);
    const admin = await createAdminFromEnv();
    console.log(`✅ Admin created: ${admin.email}`);
    console.log("   You can now remove ADMIN_PASSWORD from .env.");
  } catch (error) {
    console.error("❌ Admin not created:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

run();
