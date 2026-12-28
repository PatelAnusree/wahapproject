const test = require("node:test");
const assert = require("node:assert/strict");
const net = require("node:net");
const User = require("../models/user");
const PendingSignup = require("../models/pendingSignup");
const { sendSignupCode, EmailError } = require("../services/mailer");
const { signup } = require("../controllers/authController");

const mail = { to: "a@b.example", name: "<b>Asha</b>", code: "123456", minutes: 10 };
const brevo = { BREVO_API_KEY: "secret-key", SMTP_FROM: "WAHAP <hello@site.example>", RENDER: "true" };

test("Brevo gets the verified sender, one body and an escaped name", async (t) => {
  let sent;
  t.mock.method(global, "fetch", async (url, options) => {
    sent = { url, ...options, body: JSON.parse(options.body) };
    return new Response('{"messageId":"1"}', { status: 201 });
  });
  assert.deepEqual(await sendSignupCode(mail, brevo), { delivery: "email" });
  assert.equal(sent.url, "https://api.brevo.com/v3/smtp/email");
  assert.equal(sent.headers["api-key"], "secret-key");
  assert.deepEqual(sent.body.sender, { name: "WAHAP", email: "hello@site.example" });
  assert.deepEqual(sent.body.to, [{ email: mail.to }]);
  assert.ok(sent.body.htmlContent.includes("123456") && sent.body.htmlContent.includes("&lt;b&gt;Asha"));
  assert.equal(sent.body.textContent, undefined);
});

test("failures explain themselves without the code or the key", async (t) => {
  const fails = async (env, pattern) =>
    assert.rejects(sendSignupCode(mail, env), (error) => {
      assert.ok(error instanceof EmailError);
      assert.match(error.message, pattern);
      assert.ok(!/123456|secret/.test(error.message), error.message);
      return true;
    });
  t.mock.method(global, "fetch", async () => new Response('{"code":"unauthorized","message":"Key not found"}', { status: 401 }));
  await fails(brevo, /401 unauthorized/);
  await fails({ ...brevo, SMTP_FROM: "" }, /SMTP_FROM/);
  await fails({ RENDER: "true" }, /BREVO_API_KEY/);
  await fails({ NODE_ENV: "production" }, /BREVO_API_KEY/);
  const closed = net.createServer().listen(0, "127.0.0.1");
  await new Promise((done) => closed.once("listening", done));
  const { port } = closed.address();
  await new Promise((done) => closed.close(done));
  await fails({ SMTP_HOST: "127.0.0.1", SMTP_PORT: port, SMTP_USER: "u", SMTP_PASS: "secret" }, /SMTP on port/);
});

test("sign-up tells the visitor that the email failed, instead of a server error", async (t) => {
  t.mock.method(User, "findOne", async () => null);
  t.mock.method(PendingSignup, "findOneAndUpdate", async () => ({}));
  t.mock.method(console, "error", () => {});
  const saved = { ...process.env };
  for (const key of ["BREVO_API_KEY", "SMTP_HOST"]) delete process.env[key];
  process.env.RENDER = "true";
  const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  try {
    await signup({ body: { name: "Asha", email: "a@b.example", phone: "9876543210", password: "long-enough" } }, res);
  } finally {
    process.env = saved;
  }
  assert.equal(res.code, 503);
  assert.match(res.body.message, /could not send your verification code/);
});
