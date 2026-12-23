/**
 * Runs the real app against a temporary database on this computer.
 * Never loads the project's .env, and refuses any database that is not local.
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const mongoose = require("mongoose");

const LOCAL_HOSTS = ["127.0.0.1", "localhost", "[::1]"];

const testUri = () => {
  const uri = new URL(process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017");
  if (uri.protocol !== "mongodb:" || !LOCAL_HOSTS.includes(uri.hostname)) {
    throw new Error("Tests only run against a local MongoDB.");
  }
  uri.pathname = `/wahap_test_${process.pid}_${Date.now()}`;
  return uri.toString();
};

const startTestApp = async () => {
  process.env.JWT_SECRET = crypto.randomBytes(48).toString("hex");
  for (const key of ["CLOUDINARY_URL", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"]) {
    delete process.env[key];
  }
  const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), "wahap-test-"));
  process.env.UPLOAD_DIR = uploadDir;

  await mongoose.connect(testUri(), { serverSelectionTimeoutMS: 5000 });
  const { createApp } = require("../app");
  const { signJwt } = require("../services/jwt");
  const User = require("../models/user");
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));

  const server = createApp().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  const request = async (method, url, { user, body, headers } = {}) => {
    const isForm = body instanceof FormData;
    const response = await fetch(base + url, {
      method,
      headers: {
        ...(user ? { Authorization: `Bearer ${user.token}` } : {}),
        ...(body && !isForm ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: body && !isForm ? JSON.stringify(body) : body,
    });
    const text = await response.text();
    let data = text;
    try {
      data = JSON.parse(text);
    } catch {
      /* not JSON */
    }
    return { status: response.status, body: data, headers: response.headers };
  };

  let counter = 0;
  const createUser = async (role) => {
    counter += 1;
    const user = await User.create({
      name: `${role} ${counter}`,
      email: `${role}${counter}@example.test`,
      phone: `90000000${counter}`,
      password: "unused",
      role,
    });
    return { id: String(user._id), token: signJwt({ userId: user._id }) };
  };

  const stop = async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    fs.rmSync(uploadDir, { recursive: true, force: true });
  };

  return { request, createUser, stop, uploadDir };
};

const svg = (inner = "", size = 'viewBox="0 0 1600 900"') =>
  `<svg xmlns="http://www.w3.org/2000/svg" ${size}>${inner}</svg>`;

const form = (fields, files = {}) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  for (const [key, [content, name, type]] of Object.entries(files)) {
    data.append(key, new Blob([content], { type }), name);
  }
  return data;
};

module.exports = { startTestApp, svg, form };
