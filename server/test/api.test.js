const fs = require("fs");
const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { startTestApp, svg, form } = require("./helpers");

let app, admin, owner, other, visitor;

test.before(async () => {
  app = await startTestApp();
  [admin, owner, other, visitor] = await Promise.all(["admin", "organizer", "organizer", "user"].map(app.createUser));
});
test.after(() => app?.stop());

const createEvent = async (user, fields = {}, files) => {
  const result = await app.request("POST", "/api/events/create", {
    user,
    body: form({ name: "Expo", type: "Fest", city: "Pune", ...fields }, files),
  });
  assert.equal(result.status, 201, JSON.stringify(result.body));
  return result.body.event;
};
const plan = (content = svg()) => ({ layoutImage: [content, "../../plan.exe", "image/png"] });
const stallBody = (event, extra) => ({ eventId: event._id, name: "Books", type: "stall", x: 25, y: 40, ...extra });

test("unapproved events are hidden from everyone but their managers", async () => {
  const event = await createEvent(owner, { name: "Hidden gala" });
  for (const [user, status] of [[undefined, 404], [visitor, 404], [other, 404], [owner, 200], [admin, 200]]) {
    assert.equal((await app.request("GET", `/api/events/${event._id}`, { user })).status, status);
    assert.equal((await app.request("GET", `/api/stalls/${event._id}`, { user })).status, status);
  }
  assert.equal((await app.request("GET", "/api/events?all=true")).status, 403);
  assert.equal((await app.request("GET", "/api/events?all=true", { user: owner })).status, 403);
  assert.equal((await app.request("GET", "/api/events?query=gala")).body.length, 0);
  const all = await app.request("GET", "/api/events?all=true", { user: admin });
  assert.ok(all.body.some((e) => e._id === event._id && e.createdBy.email));
});

test("approved events are public, without the creator's email", async () => {
  const event = await createEvent(admin, { name: "Open (day)" });
  const found = await app.request("GET", `/api/events?query=${encodeURIComponent("open (DAY)")}`);
  assert.deepEqual(found.body.map((e) => e._id), [event._id]);
  assert.equal(found.body[0].createdBy.email, undefined);
  assert.equal((await app.request("GET", `/api/events/${event._id}`)).body.createdBy.email, undefined);
  assert.equal((await app.request("GET", "/api/events?query=(((")).status, 200);
  assert.equal((await app.request("GET", "/api/events?city[$ne]=x")).status, 200);
});

test("events without a status still count as approved", async () => {
  const { insertedId } = await mongoose.connection.collection("events").insertOne({ name: "Old", type: "fest", city: "Pune" });
  assert.equal((await app.request("GET", `/api/events/${insertedId}`)).status, 200);
  assert.ok((await app.request("GET", "/api/events")).body.some((e) => e._id === String(insertedId)));
});

test("bad event ids give 404, not 500", async () => {
  for (const id of ["nope", String(new mongoose.Types.ObjectId())]) {
    assert.equal((await app.request("GET", `/api/events/${id}`)).status, 404);
    assert.equal((await app.request("GET", `/api/stalls/${id}`)).status, 404);
  }
});

test("updating an event cannot change protected fields", async () => {
  const event = await createEvent(owner);
  const result = await app.request("PUT", `/api/events/${event._id}`, {
    user: owner,
    body: { ...event, name: "Renamed", status: "approved", createdBy: other.id, layoutImage: "x", imageKeys: ["local:a"], $set: { status: "approved" } },
  });
  assert.equal(result.status, 200);
  const saved = await mongoose.connection.collection("events").findOne({ name: "Renamed" });
  assert.equal(saved.status, "pending");
  assert.equal(String(saved.createdBy), owner.id);
  assert.equal(saved.layoutImage, event.layoutImage);
  assert.deepEqual(saved.imageKeys, []);
  assert.equal((await app.request("PUT", `/api/events/${event._id}`, { user: other, body: { name: "Mine" } })).status, 403);
  assert.equal((await app.request("PUT", `/api/events/${event._id}`, { user: owner, body: { name: " " } })).status, 400);
});

test("an admin edit keeps an event approved", async () => {
  const event = await createEvent(admin);
  const result = await app.request("PUT", `/api/events/${event._id}`, { user: admin, body: { city: "Delhi" } });
  assert.deepEqual([result.body.event.city, result.body.event.status], ["Delhi", "approved"]);
});

test("only the event's managers can change its stalls", async () => {
  const event = await createEvent(owner);
  const add = (user, extra) => app.request("POST", "/api/stalls/add", { user, body: stallBody(event, extra) });
  assert.equal((await add(undefined)).status, 401);
  assert.equal((await add(visitor)).status, 403);
  assert.equal((await add(other)).status, 403);
  const added = await add(owner);
  assert.equal(added.status, 200);
  assert.equal((await add(admin)).status, 200);

  const url = `/api/stalls/delete/${added.body.stall._id}`;
  assert.equal((await app.request("DELETE", url, { user: other })).status, 403);
  assert.equal((await app.request("DELETE", url, { user: owner })).status, 200);
  assert.equal((await app.request("DELETE", url, { user: owner })).status, 404);
  assert.equal((await app.request("DELETE", "/api/stalls/delete/nope", { user: owner })).status, 404);
});

test("stall input is validated", async () => {
  const event = await createEvent(owner);
  for (const extra of [{ name: " " }, { name: { a: 1 } }, { name: "x".repeat(81) }, { type: "zzz" }, { x: -1 }, { y: 101 }, { x: "abc" }, { x: null }, { y: "" }]) {
    const result = await app.request("POST", "/api/stalls/add", { user: owner, body: stallBody(event, extra) });
    assert.equal(result.status, 400, JSON.stringify(extra));
  }
  for (const eventId of ["fake", undefined, { $ne: null }]) {
    assert.equal((await app.request("POST", "/api/stalls/add", { user: owner, body: stallBody(event, { eventId }) })).status, 404);
  }
});

test("uploads are checked, renamed and served safely", async () => {
  const bad = (content, type) =>
    app.request("POST", "/api/events/create", {
      user: owner,
      body: form({ name: "a", type: "b", city: "c" }, { layoutImage: [content, "plan.png", type] }),
    });
  const before = fs.existsSync(app.uploadDir) ? fs.readdirSync(app.uploadDir).length : 0;
  assert.equal((await bad("<script>1</script>", "image/png")).status, 400);
  assert.equal((await bad(svg("<script>1</script>"), "image/svg+xml")).status, 400);
  assert.equal((await bad(Buffer.alloc(10 * 1024 * 1024 + 1), "image/png")).status, 413);
  assert.equal(fs.readdirSync(app.uploadDir).length, before);

  const event = await createEvent(owner, {}, plan());
  assert.match(event.layoutImage, /^uploads\/\d+-[a-f0-9]{16}\.svg$/);
  assert.equal(event.imageKeys, undefined);
  const served = await app.request("GET", `/${event.layoutImage}`);
  assert.equal(served.status, 200);
  assert.match(served.headers.get("content-security-policy"), /sandbox/);
  assert.equal(served.headers.get("x-content-type-options"), "nosniff");
});

test("old uploads without an extension are served as images", async () => {
  fs.writeFileSync(`${app.uploadDir}/image1`, Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(20)]));
  assert.equal((await app.request("GET", "/uploads/image1")).headers.get("content-type"), "image/jpeg");
});

test("image links must be http(s)", async () => {
  const result = await app.request("POST", "/api/events/create", {
    user: owner,
    body: form({ name: "a", type: "b", city: "c", layoutImageUrl: "uploads/../../.env" }),
  });
  assert.equal(result.status, 400);
});

test("map draft: access, creation and proportions", async () => {
  const event = await createEvent(owner, {}, plan());
  const url = `/api/events/${event._id}/map/draft`;
  for (const [user, status] of [[undefined, 401], [visitor, 403], [other, 403], [admin, 200]]) {
    assert.equal((await app.request("GET", url, { user })).status, status);
  }
  const { draft } = (await app.request("GET", url, { user: owner })).body;
  assert.deepEqual([draft.source.width, draft.source.height], [1600, 900]);
  assert.deepEqual([draft.geometry.width, draft.geometry.height, draft.geometry.features], [1000, 562.5, []]);
});

test("first opens at the same moment share one draft", async () => {
  const event = await createEvent(owner);
  const results = await Promise.all(
    Array.from({ length: 6 }, () => app.request("GET", `/api/events/${event._id}/map/draft`, { user: owner }))
  );
  assert.equal(new Set(results.map((r) => r.body.draft._id)).size, 1);
});

test("a blank map can be resized, and conflicting saves are refused", async () => {
  const event = await createEvent(owner);
  const url = `/api/events/${event._id}/map/draft`;
  const save = (body) => app.request("PUT", url, { user: owner, body });
  const saved = await save({ revision: 1, geometry: { width: 4, height: 3 } });
  assert.deepEqual([saved.body.draft.geometry.width, saved.body.draft.geometry.height, saved.body.draft.revision], [1000, 750, 2]);
  assert.equal((await save({ revision: 1, geometry: { width: 1, height: 1 } })).status, 409);
  assert.equal((await save({ revision: 2, geometry: { width: 0, height: 1 } })).status, 400);
  assert.equal((await save({ revision: 2, geometry: { width: 1, height: 1, features: [{}] } })).status, 422);
  assert.equal((await save({ geometry: {} })).status, 400);
});

test("floor plan upload updates the draft, the event and its size", async () => {
  const event = await createEvent(owner);
  const url = `/api/events/${event._id}/map/image`;
  const upload = (user, content) =>
    app.request("POST", url, { user, body: form({}, { image: [content, "p.svg", "image/svg+xml"] }) });

  assert.equal((await upload(other, svg())).status, 403);
  assert.equal((await upload(owner, "hello, not an image")).status, 400);
  const done = await upload(owner, svg("", 'viewBox="0 0 600 1200"'));
  assert.equal(done.status, 200);
  assert.deepEqual([done.body.draft.geometry.width, done.body.draft.geometry.height], [500, 1000]);
  const saved = (await app.request("GET", `/api/events/${event._id}`, { user: owner })).body;
  assert.equal(saved.layoutImage, done.body.draft.source.url);

  const resize = await app.request("PUT", `/api/events/${event._id}/map/draft`, {
    user: owner,
    body: { revision: done.body.draft.revision, geometry: { width: 1, height: 1 } },
  });
  assert.equal(resize.body.code, "SIZE_FROM_IMAGE");

  const linked = await app.request("POST", url, { user: owner, body: { url: "https://example.test/a.png", width: 800, height: 400 } });
  assert.deepEqual([linked.body.draft.geometry.width, linked.body.draft.geometry.height], [1000, 500]);
  for (const body of [{ url: "javascript:1", width: 1, height: 1 }, { url: "https://example.test/a.png" }, {}]) {
    assert.equal((await app.request("POST", url, { user: owner, body })).status, 400);
  }
});

test("deleting an event removes its stalls, visits, draft and files", async () => {
  const event = await createEvent(owner, {}, plan());
  const keep = await createEvent(owner, { name: "Keep" });
  const stall = (await app.request("POST", "/api/stalls/add", { user: owner, body: stallBody(event) })).body.stall;
  await app.request("POST", "/api/stalls/add", { user: owner, body: stallBody(keep) });
  await app.request("POST", "/api/visits/record", {
    user: visitor,
    body: { username: "V", stallId: stall._id, eventId: event._id, feedback: "Nice" },
  });
  await app.request("GET", `/api/events/${event._id}/map/draft`, { user: owner });
  await app.request("POST", `/api/events/${event._id}/map/image`, { user: owner, body: form({}, { image: [svg(), "p.svg", ""] }) });

  const files = fs.readdirSync(app.uploadDir).length;
  assert.equal((await app.request("DELETE", `/api/events/${event._id}`, { user: other })).status, 403);
  assert.equal((await app.request("DELETE", `/api/events/${event._id}`, { user: owner })).status, 200);

  const db = mongoose.connection;
  const eventId = new mongoose.Types.ObjectId(event._id);
  assert.equal(await db.collection("stalls").countDocuments({ eventId: event._id }), 0);
  assert.equal(await db.collection("visits").countDocuments({ eventId }), 0);
  assert.equal(await db.collection("venuemapdrafts").countDocuments({ eventId }), 0);
  assert.equal(fs.readdirSync(app.uploadDir).length, files - 2);
  assert.equal(await db.collection("stalls").countDocuments({ eventId: keep._id }), 1);
});
