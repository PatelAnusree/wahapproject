const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { PassThrough } = require("node:stream");
const test = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { startTestApp } = require("./helpers");
const { publicEnv } = require("../../client/sync-env");

const GOOD = "correct horse battery";
const SERVER = path.join(__dirname, "..");

let app, User, accounts, tokens, seedDB, runReset;

test.before(async () => {
  app = await startTestApp();
  User = require("../models/user");
  accounts = require("../services/adminAccounts");
  tokens = require("../services/jwt");
  seedDB = require("../config/seed");
  ({ runReset } = require("../config/resetAdminPassword"));
});
test.after(() => app?.stop());
test.beforeEach(async (t) => {
  await User.deleteMany({});
  for (const key of ["ADMIN_EMAIL", "ADMIN_PASSWORD"]) delete process.env[key];
  for (const method of ["log", "warn", "error"]) t.mock.method(console, method, () => {});
});

const addUser = async (role, email, password = "old password here") =>
  User.create({ name: role, email, phone: email, role, password: await bcrypt.hash(password, 4) });
const signIn = (email, password) => app.request("POST", "/api/auth/signin", { body: { email, password } });

const withSecret = (value, check) => {
  const saved = process.env.JWT_SECRET;
  if (value === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = value;
  try {
    return check();
  } finally {
    process.env.JWT_SECRET = saved;
  }
};

test("missing, short and placeholder JWT secrets are refused without being printed", () => {
  for (const value of [undefined, "", "   ", "tiny-one", `${"x".repeat(40)}_change_in_production`, `jwt_secret_${"x".repeat(40)}`]) {
    withSecret(value, () => {
      assert.throws(() => tokens.getJwtSecret(), (e) => /JWT_SECRET/.test(e.message) && !(value?.trim() && e.message.includes(value)));
      assert.throws(() => tokens.signJwt({ a: 1 }));
    });
  }
  withSecret(crypto.randomBytes(48).toString("hex"), () => assert.equal(tokens.verifyJwt(tokens.signJwt({ a: 1 })).a, 1));
});

test("the server exits before connecting when the secret is unusable", () => {
  for (const JWT_SECRET of ["   ", "tiny-one"]) {
    // Unreachable local address: proves nothing depends on a real database.
    const env = { ...process.env, JWT_SECRET, MONGODB_URI: "mongodb://127.0.0.1:1/none", PORT: "0" };
    const result = spawnSync(process.execPath, ["index.js"], { cwd: SERVER, env, encoding: "utf8", timeout: 15000 });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /JWT_SECRET/);
    assert.doesNotMatch(result.stdout + result.stderr, /DB connection|tiny-one/);
  }
});

test("forged tokens are rejected", async () => {
  const admin = await addUser("admin", "a@example.test");
  const me = (token) => app.request("GET", "/api/auth/me", { user: { token } }).then((r) => r.status);
  assert.equal(await me(tokens.signJwt({ userId: admin._id })), 200);
  assert.equal(await me(jwt.sign({ userId: admin._id }, "some-other-secret")), 401);
  assert.equal(await me(jwt.sign({ userId: admin._id }, null, { algorithm: "none" })), 401);
  assert.equal(await me(jwt.sign({ userId: admin._id }, process.env.JWT_SECRET, { algorithm: "HS512" })), 401);
});

test("no default secrets remain in the source", () => {
  const files = ["setup.js", "config/seed.js", "config/createAdmin.js", "index.js", "controllers/authController.js"];
  for (const file of files) {
    const source = fs.readFileSync(path.join(SERVER, file), "utf8");
    assert.doesNotMatch(source, /(PASSWORD|SECRET)\s*\|\|\s*["'`]/, file);
    assert.doesNotMatch(source, /JWT_SECRET=[A-Za-z0-9]/, file);
  }
});

test("only public settings reach the client", () => {
  const output = publicEnv("MONGODB_URI=db\r\nJWT_SECRET=s\r\nPORT=5000\r\n# REACT_APP_OLD=1\r\nREACT_APP_API_URL=http://x\r\nSMTP_PASS=p\r\n");
  const lines = output.split("\n").filter((line) => line && !line.startsWith("#"));
  assert.deepEqual(lines, ["REACT_APP_API_URL=http://x", "PORT=3000"]);
});

test("admin password rules", () => {
  assert.equal(accounts.adminPasswordProblem(GOOD), null);
  for (const bad of [undefined, "", "short", "Wahap-long-enough", "my-ADMIN-account-1", "changeme-please-1", "é".repeat(40)]) {
    assert.ok(accounts.adminPasswordProblem(bad), String(bad));
  }
});

test("a new database gets no admin without a strong password", async () => {
  for (const password of [undefined, "weak"]) {
    process.env.ADMIN_EMAIL = "boss@example.test";
    if (password) process.env.ADMIN_PASSWORD = password;
    await seedDB();
    assert.equal(await User.countDocuments(), 0);
  }
  process.env.ADMIN_PASSWORD = GOOD;
  await seedDB();
  const signedIn = await signIn("boss@example.test", GOOD);
  assert.deepEqual([signedIn.status, signedIn.body.user.role], [200, "admin"]);
  assert.equal(await require("../models/event").countDocuments(), 9);
});

test("startup and admin creation never change existing accounts", async () => {
  Object.assign(process.env, { ADMIN_EMAIL: "Boss@example.test", ADMIN_PASSWORD: GOOD });
  const user = await addUser("user", "boss@example.test");
  await seedDB();
  await assert.rejects(accounts.createAdminFromEnv(), /already exists/);
  let after = await User.findById(user._id);
  assert.deepEqual([after.role, after.password], ["user", user.password]);

  const admin = await addUser("admin", "real@example.test");
  await seedDB();
  after = await User.findById(admin._id);
  assert.equal(after.password, admin.password);
  assert.equal(await User.countDocuments(), 2);
});

test("a reset changes one admin and signs out old sessions", async () => {
  const admin = await addUser("admin", "one@example.test");
  const second = await addUser("admin", "two@example.test");
  const user = await addUser("user", "user@example.test");
  const issued = (u) => ({ token: tokens.signJwt({ userId: u._id, iat: Math.floor(Date.now() / 1000) - 60 }) });
  const [oldSession, otherSession] = [issued(admin), issued(second)];

  await assert.rejects(accounts.resetAdminPassword("user@example.test", GOOD), /Nothing was changed/);
  await assert.rejects(accounts.resetAdminPassword("nobody@example.test", GOOD), /Nothing was changed/);
  await assert.rejects(accounts.resetAdminPassword("one@example.test", "weak"));
  assert.equal((await User.findById(user._id)).password, user.password);

  await accounts.resetAdminPassword(" ONE@example.test ", GOOD);
  assert.equal((await signIn("one@example.test", "old password here")).status, 401);
  const fresh = await signIn("one@example.test", GOOD);
  assert.equal(fresh.status, 200);
  assert.equal((await app.request("GET", "/api/auth/me", { user: fresh.body })).status, 200);
  assert.equal((await app.request("GET", "/api/auth/me", { user: oldSession })).status, 401);
  assert.equal((await app.request("GET", "/api/auth/me", { user: otherSession })).status, 200);
  assert.match((await User.findById(admin._id)).password, /^\$2[aby]\$12\$/);
});

/** Types each answer when its question appears, and records everything shown. */
const converse = async (answers) => {
  const input = new PassThrough();
  const output = new PassThrough();
  let shown = "";
  const remaining = [...answers];
  output.on("data", (chunk) => {
    shown += chunk;
    if (/(: )$/.test(String(chunk)) && remaining.length) {
      const answer = remaining.shift();
      setImmediate(() => input.write(answer));
    }
  });
  const error = await runReset(input, output).then(() => null, (e) => e);
  return { shown, error };
};

test("the reset prompt hides the password and needs confirmation", async () => {
  const admin = await addUser("admin", "one@example.test");
  const unchanged = async () => assert.equal((await User.findById(admin._id)).password, admin.password);

  for (const [answers, reason] of [
    [["nobody@example.test\r"], /No admin account/],
    [["one@example.test\r", "weak\r"], /at least 12/],
    [["one@example.test\r", `${GOOD}\r`, "something different\r"], /do not match/],
    [["one@example.test\r", `${GOOD}\r`, `${GOOD}\r`, "no\r"], /Cancelled/],
    [["one@example.test\r", "\x03"], /Cancelled/],
  ]) {
    const { shown, error } = await converse(answers);
    assert.match(error.message, reason);
    assert.ok(!shown.includes(GOOD));
    await unchanged();
  }

  const { shown, error } = await converse(["one@example.test\r", `${GOOD}\r`, `${GOOD}\r`, "yes\r"]);
  assert.equal(error, null);
  assert.ok(!shown.includes(GOOD));
  assert.match(shown, /Password changed/);
  assert.equal((await signIn("one@example.test", GOOD)).status, 200);
});
