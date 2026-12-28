const test = require("node:test");
const assert = require("node:assert/strict");
const { deploymentWarnings } = require("../config/deployCheck");
const { isAllowedOrigin } = require("../app");
const { problem } = require("../../client/check-env");
const { startTestApp } = require("./helpers");

const good = {
  FRONTEND_URL: "https://site.example", CLOUDINARY_URL: "x", SMTP_HOST: "h", SMTP_USER: "u", SMTP_PASS: "hidden-value", SMTP_PORT: "2525",
};

test("deployment problems are reported without showing values", () => {
  assert.deepEqual(deploymentWarnings(good), []);
  assert.equal(deploymentWarnings({}).length, 3);
  const blocked = deploymentWarnings({ ...good, SMTP_PORT: "587" });
  assert.match(blocked[0], /2525/);
  assert.ok(!blocked[0].includes("hidden-value"));
  const brevo = { FRONTEND_URL: good.FRONTEND_URL, CLOUDINARY_URL: "x", BREVO_API_KEY: "hidden-value" };
  assert.match(deploymentWarnings(brevo)[0], /SMTP_FROM/);
  assert.deepEqual(deploymentWarnings({ ...brevo, SMTP_FROM: "hello@site.example" }), []);
});

test("only the configured sites may call the API", () => {
  const saved = process.env.FRONTEND_URL;
  process.env.FRONTEND_URL = "https://site.example/, https://www.site.example";
  try {
    assert.equal(isAllowedOrigin("https://site.example"), true);
    assert.equal(isAllowedOrigin("https://www.site.example"), true);
    for (const bad of ["https://evil.example", "https://site.example.evil.example", "http://site.example"]) {
      assert.equal(isAllowedOrigin(bad), false, bad);
    }
  } finally {
    if (saved === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = saved;
  }
});

test("a Render build needs the API's public address; local builds do not", () => {
  assert.equal(problem({}), null);
  assert.equal(problem({ RENDER: "true", REACT_APP_API_URL: "https://api.example" }), null);
  for (const url of [undefined, "http://localhost:5000", "https://api.example/api"]) {
    assert.ok(problem({ RENDER: "true", REACT_APP_API_URL: url }), String(url));
  }
});

test("the health check follows the database connection", async () => {
  const app = await startTestApp();
  try {
    assert.equal((await app.request("GET", "/healthz")).status, 200);
  } finally {
    await app.stop();
  }
});
