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
  const saved = await save({ revision: 1, geometry: { width: 4, height: 3, features: [] } });
  assert.deepEqual([saved.body.draft.geometry.width, saved.body.draft.geometry.height, saved.body.draft.revision], [1000, 750, 2]);
  assert.equal((await save({ revision: 1, geometry: { width: 1, height: 1, features: [] } })).status, 409);
  assert.equal((await save({ revision: 2, geometry: { width: 0, height: 1, features: [] } })).status, 400);
  assert.equal((await save({ revision: 2, geometry: { width: 1, height: 1 } })).status, 400);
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
    body: { revision: done.body.draft.revision, geometry: { width: 1, height: 1, features: [] } },
  });
  assert.deepEqual([resize.body.draft.geometry.width, resize.body.draft.geometry.height], [500, 1000]);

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

test("map shapes are saved cleaned, and survive a new floor plan", async () => {
  const event = await createEvent(owner);
  const elsewhere = await createEvent(owner);
  const addStall = async (e) =>
    (await app.request("POST", "/api/stalls/add", { user: owner, body: stallBody(e) })).body.stall._id;
  const [mine, foreign] = [await addStall(event), await addStall(elsewhere)];
  const rect = { type: "rect", x: 100, y: 100, w: 60, h: 40, rotation: 15 };
  const place = (id, stallId, extra) => ({
    id, kind: "place", placeType: "stall", label: "<b>Tea</b>", shape: rect, stallId, entrance: { edge: 2, offset: 0.5 }, ...extra,
  });
  const features = [
    place("a", mine, { evil: 1, shape: { ...rect, $where: "x" } }),
    place("b", foreign),
    place("c", mine),
    { id: "w", kind: "wall", shape: { type: "polyline", points: [[0, 0], [10, 0]], thickness: 6 } },
  ];
  const url = `/api/events/${event._id}/map`;
  const saved = await app.request("PUT", `${url}/draft`, {
    user: owner,
    body: { revision: 1, geometry: { width: 1, height: 1, metersPerUnit: 0.08, features } },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  const [a, b, c, w] = saved.body.draft.geometry.features;
  assert.deepEqual(a, { id: "a", kind: "place", shape: rect, placeType: "stall", label: "<b>Tea</b>", stallId: mine, entrance: { edge: 2, offset: 0.5 } });
  assert.deepEqual([b.stallId, c.stallId], [null, null]);
  assert.deepEqual(w, features[3]);

  const image = await app.request("POST", `${url}/image`, { user: owner, body: form({}, { image: [svg(), "p.svg", ""] }) });
  assert.equal(image.body.draft.geometry.features.length, 4);
  assert.equal(image.body.draft.geometry.metersPerUnit, 0.08);

  assert.equal((await app.request("PUT", `${url}/draft`, { user: other, body: { revision: 3, geometry: { features } } })).status, 403);
});

test("a map larger than the normal request limit can be saved", async () => {
  const event = await createEvent(owner);
  const features = Array.from({ length: 800 }, (_, i) => ({
    id: `s${i}`, kind: "place", placeType: "stall", label: `Stall ${i}`,
    shape: { type: "rect", x: i, y: i, w: 10, h: 10, rotation: 0 }, entrance: { edge: 0, offset: 0.5 },
  }));
  const body = { revision: 1, geometry: { width: 1, height: 1, features } };
  assert.ok(JSON.stringify(body).length > 100 * 1024);
  const saved = await app.request("PUT", `/api/events/${event._id}/map/draft`, { user: owner, body });
  assert.equal(saved.body.draft?.geometry.features.length, 800);
});

const goodMap = () => {
  const rect = (x, y, w, h) => ({ type: "rect", x, y, w, h, rotation: 0 });
  const place = (id, shape, placeType, entrance = null) => ({ id, kind: "place", placeType, label: id, shape, stallId: null, entrance });
  return [
    { id: "c", kind: "corridor", shape: rect(500, 500, 1000, 100) },
    place("In", rect(20, 500, 40, 40), "entry"),
    place("Tea", rect(300, 400, 80, 80), "stall", { edge: 2, offset: 0.5 }),
  ];
};
const saveMap = (event, revision, features, user = owner) =>
  app.request("PUT", `/api/events/${event._id}/map/draft`, { user, body: { revision, geometry: { width: 1, height: 1, features } } });

test("publishing: only managers, only valid maps, and visible once approved", async () => {
  const event = await createEvent(owner);
  const url = `/api/events/${event._id}/map`;
  const publish = (user, revision) => app.request("POST", `${url}/publish`, { user, body: { revision } });

  assert.equal((await publish(undefined, 1)).status, 401);
  for (const user of [visitor, other]) {
    assert.equal((await publish(user, 1)).status, 403);
    assert.equal((await app.request("POST", `${url}/validate`, { user })).status, 403);
    assert.equal((await app.request("GET", `${url}/versions`, { user })).status, 403);
    assert.equal((await app.request("POST", `${url}/versions/1/restore`, { user })).status, 403);
  }

  const empty = await publish(owner, 1);
  assert.equal(empty.status, 422);
  assert.ok(empty.body.errors.some(({ code }) => code === "NO_ENTRY"));
  assert.equal((await app.request("GET", url, { user: owner })).body.code, "MAP_NOT_PUBLISHED");

  await saveMap(event, 1, goodMap());
  const checked = await app.request("POST", `${url}/validate`, { user: owner });
  assert.deepEqual(checked.body.errors, []);
  assert.equal(Buffer.from(checked.body.nav.cells, "base64").length, checked.body.nav.cols * checked.body.nav.rows);

  assert.equal((await publish(owner, 1)).status, 409);
  const done = await publish(owner, 2);
  assert.equal(done.status, 201, JSON.stringify(done.body));
  assert.deepEqual([done.body.version, done.body.draft.revision], [1, 3]);

  assert.equal((await app.request("GET", url)).status, 404);
  await app.request("PUT", `/api/events/${event._id}/approve`, { user: admin });
  const seen = await app.request("GET", url);
  assert.equal(seen.status, 200);
  assert.equal(seen.body.map.geometry.features.length, 3);
  assert.ok(seen.body.map.nav.access.every(({ stallId }) => stallId));
  assert.equal((await app.request("GET", url, { headers: { "If-None-Match": seen.headers.get("etag"), "Cache-Control": "max-age=0" } })).status, 304);
});

test("publishing again keeps stall identities; old versions can be restored", async () => {
  const event = await createEvent(owner);
  const url = `/api/events/${event._id}/map`;
  const live = (await app.request("POST", "/api/stalls/add", { user: owner, body: stallBody(event, { name: "Old name" }) })).body.stall;
  const features = goodMap();
  features[2].stallId = live._id;
  await saveMap(event, 1, features);
  const first = (await app.request("POST", `${url}/publish`, { user: owner, body: { revision: 2 } })).body;
  const stalls = async () => (await app.request("GET", `/api/stalls/${event._id}`, { user: owner })).body;
  const before = await stalls();
  assert.equal(before.length, 2);
  assert.deepEqual([before.find((s) => s._id === live._id).name, before.find((s) => s._id === live._id).x], ["Tea", 30]);

  const changed = first.draft.geometry.features.map((f) => (f.id === "Tea" ? { ...f, label: "Coffee" } : f));
  await saveMap(event, 3, changed);
  const second = (await app.request("POST", `${url}/publish`, { user: owner, body: { revision: 4 } })).body;
  assert.equal(second.version, 2);
  assert.deepEqual((await stalls()).map((s) => s._id).sort(), before.map((s) => s._id).sort());

  const listed = (await app.request("GET", `${url}/versions`, { user: owner })).body.versions;
  assert.deepEqual(listed.map((v) => [v.version, v.active]), [[2, true], [1, false]]);
  const restored = await app.request("POST", `${url}/versions/1/restore`, { user: owner });
  assert.ok(restored.body.draft.geometry.features.some(({ label }) => label === "Tea"));
  assert.equal((await app.request("GET", url, { user: owner })).body.map.version, 2);
  assert.equal((await app.request("POST", `${url}/versions/9/restore`, { user: owner })).status, 404);

  await app.request("DELETE", `/api/events/${event._id}`, { user: owner });
  assert.equal(await mongoose.connection.collection("venuemapversions").countDocuments({ eventId: new mongoose.Types.ObjectId(event._id) }), 0);
});

test("clients cannot choose the active map, and route settings are checked", async () => {
  const event = await createEvent(owner, { activeMapVersionId: "x" });
  await app.request("PUT", `/api/events/${event._id}`, { user: owner, body: { activeMapVersionId: String(new mongoose.Types.ObjectId()) } });
  assert.equal((await app.request("GET", `/api/events/${event._id}`, { user: owner })).body.activeMapVersionId, undefined);
  const save = (nav) =>
    app.request("PUT", `/api/events/${event._id}/map/draft`, { user: owner, body: { revision: 1, geometry: { width: 1, height: 1, features: [], nav } } });
  for (const nav of [{ cellSize: 0.01 }, { cellSize: "5" }, { movement: 5 }, { clearance: -1 }]) assert.equal((await save(nav)).status, 400);
  assert.deepEqual((await save({ cellSize: 2.5, movement: 8 })).body.draft.geometry.nav, { cellSize: 2.5, clearance: 4, movement: 8 });
});

test("the admin list includes past events, the public list does not", async () => {
  const past = await createEvent(admin, { name: "Long ago", date: "2020-01-01" });
  const has = async (url, user) => (await app.request("GET", url, { user })).body.some((e) => e._id === past._id);
  assert.equal(await has("/api/events?all=true", admin), true);
  assert.equal(await has("/api/events"), false);
});

test("publishing takes over the stall list: removed places are archived, and come back when restored", async () => {
  const event = await createEvent(owner);
  const url = `/api/events/${event._id}/map`;
  const extra = (await app.request("POST", "/api/stalls/add", { user: owner, body: stallBody(event, { name: "Not on the plan" }) })).body.stall;
  const names = async () => (await app.request("GET", `/api/stalls/${event._id}`, { user: owner })).body.map((s) => s.name).sort();
  const publish = (revision) => app.request("POST", `${url}/publish`, { user: owner, body: { revision } });

  await saveMap(event, 1, goodMap());
  const first = (await publish(2)).body.draft;
  assert.deepEqual(await names(), ["In", "Tea"]);
  assert.ok(await mongoose.connection.collection("stalls").findOne({ name: "Not on the plan" }));

  const add = await app.request("POST", "/api/stalls/add", { user: owner, body: stallBody(event) });
  assert.deepEqual([add.status, add.body.code], [409, "MAP_PUBLISHED"]);
  assert.equal((await app.request("DELETE", `/api/stalls/delete/${extra._id}`, { user: owner })).status, 409);

  const teaId = first.geometry.features.find(({ id }) => id === "Tea").stallId;
  const other = { ...goodMap()[2], id: "Books", label: "Books" };
  await saveMap(event, 3, [...first.geometry.features.filter(({ id }) => id !== "Tea"), other]);
  await publish(4);
  assert.deepEqual(await names(), ["Books", "In"]);

  const restored = (await app.request("POST", `${url}/versions/1/restore`, { user: owner })).body.draft;
  const again = (await publish(restored.revision)).body.draft;
  assert.equal(again.geometry.features.find(({ id }) => id === "Tea").stallId, teaId);
  assert.deepEqual(await names(), ["In", "Tea"]);
});
