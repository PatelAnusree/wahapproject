/**
 * Creates a demo organizer with one approved event, for trying out the map editor.
 * The password is random, shown once, and never stored in the project.
 *
 *   npm run demo:organizer
 *
 * It uses the database in the root .env. To use another one, pass its name:
 *
 *   npm run demo:organizer -- wahap_live
 *
 * Running it again gives the same demo account a new password. No other account is changed.
 */
require("dotenv").config({ path: require("path").join(__dirname, "../../.env"), quiet: true });
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const connect = require("./connect");
const User = require("../models/user");
const Event = require("../models/event");

const EMAIL = "demo.organizer@example.com"; // example.com is reserved, so this can never be someone's address
const EVENT = {
  name: "Deccan Craft & Food Mela (demo)",
  type: "fest",
  city: "Hyderabad",
  address: "Demo venue",
  duration: "2 days",
  ticketType: "Free",
  language: "Telugu, Hindi, English",
  aboutEvent: "A demo event for trying the venue map: craft stalls, food, a main stage and a kids’ play area.",
  status: "approved",
};
const DAY = 24 * 60 * 60 * 1000;
const dayFromNow = (days) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);

const createDemoOrganizer = async () => {
  const password = crypto.randomBytes(12).toString("base64url");
  const user = await User.findOneAndUpdate(
    { email: EMAIL },
    {
      $set: { password: await bcrypt.hash(password, 12), passwordChangedAt: new Date(), role: "organizer", organizerStatus: "approved" },
      $setOnInsert: { name: "Demo Organizer", city: "Hyderabad" },
    },
    { upsert: true, returnDocument: "after" }
  );
  const existing = await Event.findOne({ createdBy: user._id });
  const event = existing || (await Event.create({ ...EVENT, date: dayFromNow(30), endDate: dayFromNow(31), createdBy: user._id }));
  return { email: EMAIL, password, event };
};

const run = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
    if (!mongoUri) throw new Error("MONGODB_URI not set. Check your root .env file.");
    const [dbName] = process.argv.slice(2);
    await connect(mongoUri, dbName ? { dbName } : {});
    const events = await Event.countDocuments();
    if (dbName && !events) throw new Error(`The database "${dbName}" has no events. Check the name in MongoDB Atlas.`);
    const { email, password, event } = await createDemoOrganizer();
    console.log(`✅ Demo organizer is ready in the database "${mongoose.connection.name}" (${events} events before this).`);
    console.log(`   Email:    ${email}`);
    console.log(`   Password: ${password}   (shown only now)`);
    console.log(`   Map page: /organizer/map/${event._id}`);
  } catch (error) {
    console.error("❌ Demo organizer not created:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

// Started from "npm run", or from node -e with a DNS setting.
if (process.env.NODE_TEST_CONTEXT === undefined) run();

module.exports = { createDemoOrganizer };
