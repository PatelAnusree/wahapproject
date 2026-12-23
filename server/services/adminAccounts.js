const bcrypt = require("bcryptjs");
const User = require("../models/user");

const BCRYPT_ROUNDS = 12; // same as sign-up
const MIN_LENGTH = 12;
const MAX_BYTES = 72; // bcrypt ignores anything beyond this
const GUESSABLE = /wahap|admin|password|change\s*me/i;

/** Returns a reason the password is unacceptable, or null if it is fine. */
const adminPasswordProblem = (password) => {
  if (typeof password !== "string" || password.length < MIN_LENGTH) {
    return `Password must be at least ${MIN_LENGTH} characters.`;
  }
  if (Buffer.byteLength(password) > MAX_BYTES) return `Password must be at most ${MAX_BYTES} bytes.`;
  if (GUESSABLE.test(password)) {
    return 'Password must not contain "wahap", "admin", "password" or "changeme".';
  }
  return null;
};

const assertAdminPassword = (password) => {
  const problem = adminPasswordProblem(password);
  if (problem) throw new Error(problem);
};

const normalizeEmail = (email) => String(email || "").trim().toLowerCase();

const findAdmin = (email) => User.findOne({ email: normalizeEmail(email), role: "admin" });

/**
 * Create the first admin from ADMIN_EMAIL and ADMIN_PASSWORD.
 * Never changes an account that already exists.
 */
const createAdminFromEnv = async () => {
  const email = normalizeEmail(process.env.ADMIN_EMAIL);
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD to create the admin account.");
  assertAdminPassword(password);

  if (await User.exists({ email })) {
    throw new Error("An account with ADMIN_EMAIL already exists. It was not changed.");
  }
  return User.create({
    name: process.env.ADMIN_NAME || "WAHAP Admin",
    email,
    phone: process.env.ADMIN_PHONE || "9000000000",
    password: await bcrypt.hash(password, BCRYPT_ROUNDS),
    role: "admin",
  });
};

/** Change one existing admin's password and sign that admin out everywhere. */
const resetAdminPassword = async (email, password) => {
  assertAdminPassword(password);
  const result = await User.updateOne(
    { email: normalizeEmail(email), role: "admin" },
    { $set: { password: await bcrypt.hash(password, BCRYPT_ROUNDS), passwordChangedAt: new Date() } }
  );
  if (result.matchedCount !== 1) throw new Error("No admin account has that email. Nothing was changed.");
};

module.exports = { adminPasswordProblem, createAdminFromEnv, findAdmin, resetAdminPassword };
