const express = require("express");
const cors = require("cors");

const mapRoutes = require("./routes/mapRoutes");
const eventRoutes = require("./routes/eventRoutes");
const stallRoutes = require("./routes/stallRoutes");
const visitRoutes = require("./routes/visitRoutes");
const bannerRoutes = require("./routes/bannerRoutes");
const authRoutes = require("./routes/authRoutes");
const organizerRoutes = require("./routes/organizerRoutes");
const locationRoutes = require("./routes/locationRoutes");
const { serveUploads } = require("./middleware/serveUploads");
const errorHandler = require("./middleware/errorHandler");

const allowedOrigins = () => [
  process.env.FRONTEND_URL || "http://localhost:3000",
];

const isAllowedOrigin = (origin) =>
  !origin || allowedOrigins().includes(origin) || /^http:\/\/localhost:\d+$/.test(origin);

const createApp = () => {
  const app = express();

  app.use(cors({
    origin: (origin, callback) =>
      isAllowedOrigin(origin) ? callback(null, true) : callback(new Error("Not allowed by CORS")),
    credentials: true,
  }));

  app.use("/uploads", serveUploads);

  // Mounted before the global JSON parser: map drafts can exceed its 100 KB limit.
  app.use("/api/events/:eventId/map", mapRoutes);

  app.use(express.json());

  app.use("/api/auth", authRoutes);
  app.use("/api/events", eventRoutes);
  app.use("/api/stalls", stallRoutes);
  app.use("/api/visits", visitRoutes);
  app.use("/api/banners", bannerRoutes);
  app.use("/api/organizer", organizerRoutes);
  app.use("/api/location", locationRoutes);

  app.get("/", (_req, res) => {
    res.send("✅ WAHAP API Running");
  });

  app.use(errorHandler);

  return app;
};

module.exports = { createApp, isAllowedOrigin };
