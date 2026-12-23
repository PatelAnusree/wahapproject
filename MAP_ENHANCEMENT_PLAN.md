# WAHAP Map Enhancement Plan

Reference for all venue map, navigation, review, chat and analytics work. Read it before starting a phase and update it when a phase ends.

| | |
|---|---|
| **Current phase** | Phase 5 complete except a speed check on a real phone. Next: Phase 6 (verified visits and reviews) |
| **Decisions** | D1-D6 approved as recommended on 2026-12-23 |
| **Last updated** | 2026-12-23 |

**Rule for checkboxes:** tick an item only when it is implemented *and* its test has passed. Record what was run in the phase log (section 13).

## Contents

1. [Summary and decisions needed](#1-summary-and-decisions-needed)
2. [Existing architecture](#2-existing-architecture)
3. [Problems found](#3-problems-found)
4. [Target architecture](#4-target-architecture)
5. [Database schemas](#5-database-schemas)
6. [API endpoints](#6-api-endpoints)
7. [Socket.IO events](#7-socketio-events)
8. [Coordinates and geometry](#8-coordinates-and-geometry)
9. [Navigation grid and A*](#9-navigation-grid-and-a)
10. [Scheduling and access rules](#10-scheduling-and-access-rules)
11. [Phase checklist](#11-phase-checklist)
12. [Testing strategy](#12-testing-strategy)
13. [Phase log](#13-phase-log)

---

## 1. Summary and decisions needed

### 1.1 Where the code differs from the brief

The brief asks us to extend several things that do not exist in this repository.

| The brief assumes | What the code has |
|---|---|
| Existing Socket.IO to extend | None. No socket package, and `index.js` uses plain `app.listen`. It must be added. |
| Cloudinary or similar image storage | Local disk only, through Multer into `server/uploads/`. |
| Event opening and closing times | None. `date` and `endDate` are optional strings; `duration` is free text. No timezone. |
| Uploaded layouts shown on the map | Never shown. The image is stored, but both maps draw a hard-coded 800x800 SVG. |
| Visit tracking to reuse | An unverified form post. The displayed name comes from the client and "visited" lives in `localStorage`. |
| Attendees of an event | No registration, ticket or check-in model. An attendee is any signed-in user. |
| Stall representatives | No such role. Roles are `user`, `organizer`, `admin`. |

### 1.2 Fix first

1. **The map editor cannot save.** It sends no login token, so the server rejects every add with 401. Deletes are rejected too, but the editor removes the stall from the screen anyway.
2. **Any organizer can add or delete stalls on any event.** Stall names are also inserted into the map as raw HTML, so one organizer could run script in an admin's browser and read the login token.
3. **A database username and password are written in `render.yaml`.** Change that password now, independently of this project.

### 1.3 Decisions needed

All six recommended options were approved on 2026-12-23.

| # | Decision | Recommended | Alternative and trade-off |
|---|---|---|---|
| D1 | Image storage | Add Cloudinary behind a small storage module; keep local disk as the fallback when no keys are set | Disk only: no account needed, but Render's free plan loses uploads on restart, and teammates sharing one database cannot see each other's files |
| D2 | Stall QR type | Signed printed QR by default, with an optional rotating on-screen QR per event | Rotating only: much harder to share, but every stall needs a screen |
| D3 | Old events with no opening hours | Reviews and chat stay closed until the organizer sets hours | Treat the whole event day as open: friendlier, but breaks the "official hours only" rule |
| D4 | Old feedback posts | Keep visible, labelled "unverified", excluded from ratings; the old write endpoint is switched off in Phase 6 | Hide them: cleaner, but loses content |
| D5 | Who can chat | Any signed-in user, on an approved event, during opening hours | Verified visitors only: less spam, but people could not ask "is there a queue?" before going |
| D6 | Re-approval after organizer edits | Map, schedule and pause changes do **not** send an event back to pending; edits to its details still do | Re-approve everything: more admin control, but a live schedule fix would close chat mid-event |

---

## 2. Existing architecture

### 2.1 Stack

- **Client:** React 19, Create React App (`react-scripts` 5), React Router 7, axios and `fetch`, Leaflet 1.9 with react-leaflet 5, `jsqr`, `qrcode.react`. Plain CSS.
- **Server:** Express 5, Mongoose 9, Multer 2, JWT, bcryptjs, Nodemailer. CommonJS.
- **Database:** MongoDB Atlas. The README describes one database shared by the whole team.
- **Tests:** the server has none. The client has only the CRA sample test, which fails.

### 2.2 Relevant files

| Area | Files |
|---|---|
| Server entry | [server/index.js](server/index.js), [server/config/db.js](server/config/db.js), [server/config/seed.js](server/config/seed.js) |
| Auth | [server/middleware/auth.js](server/middleware/auth.js), [server/controllers/authController.js](server/controllers/authController.js) |
| Events | [server/models/event.js](server/models/event.js), [server/controllers/eventcontroller.js](server/controllers/eventcontroller.js), [server/routes/eventRoutes.js](server/routes/eventRoutes.js) |
| Stalls | [server/models/stall.js](server/models/stall.js), [server/controllers/stallController.js](server/controllers/stallController.js), [server/routes/stallRoutes.js](server/routes/stallRoutes.js) |
| Visits and feedback | [server/models/Visit.js](server/models/Visit.js), [server/controllers/visitController.js](server/controllers/visitController.js), [server/routes/visitRoutes.js](server/routes/visitRoutes.js) |
| Uploads | [server/middleware/upload.js](server/middleware/upload.js) |
| Client shell | [client/src/App.js](client/src/App.js), [client/src/context/AuthContext.js](client/src/context/AuthContext.js) |
| Map editor | [client/src/pages/AdminMapeditor.js](client/src/pages/AdminMapeditor.js), used by both admins and organizers |
| Visitor map | [client/src/components/VenueMap.jsx](client/src/components/VenueMap.jsx), [client/src/pages/EventMap.jsx](client/src/pages/EventMap.jsx), [client/src/pages/Eventdetails.jsx](client/src/pages/Eventdetails.jsx) |
| Event forms | [client/src/pages/Admincreateevent.js](client/src/pages/Admincreateevent.js), [OrganizerCreateEvent.jsx](client/src/pages/OrganizerCreateEvent.jsx), [AdminEditEvent.jsx](client/src/pages/AdminEditEvent.jsx), [OrganizerEditEvent.jsx](client/src/pages/OrganizerEditEvent.jsx) |
| Dashboards | [AdminDashboard.jsx](client/src/pages/AdminDashboard.jsx), [OrganizerDashboard.jsx](client/src/pages/OrganizerDashboard.jsx) |
| QR scanner | [client/src/pages/QrScanner.jsx](client/src/pages/QrScanner.jsx) |

`MAPS_IMPLEMENTATION_GUIDE.md` and `TECH_STACK_DOCUMENTATION.md` are partly out of date (for example, they say passwords are stored in plain text; they are hashed). Trust the code.

### 2.3 Data flow today

**Creating an event.** The form posts multipart data to `POST /api/events/create`. Multer writes the files to disk. An admin's event is approved immediately; an organizer's starts as `pending`. The client then opens the editor at `/admin/map/:id?layout=<path>` or `/organizer/map/:id?layout=<path>`.

**Editing the map.** The editor uses `?layout=` only to decide whether to show an error page. It never displays the image. A click snaps to the nearest of 16 fixed points (12.5, 37.5, 62.5 or 87.5 on each axis). Each item becomes one `Stall` document: `{ eventId, name, type, x, y }`. Entrances, exits and restrooms are also `Stall` documents.

**Viewing the map.** `VenueMap` loads `GET /api/stalls/:eventId` and places a marker at Leaflet position `[100 - y, x]` over the hard-coded background.

**Routing.** `buildRoutes()` draws one or two bent lines through the 16-point grid. It knows nothing about walls or stalls.

**Visiting.** The popup posts to `POST /api/visits/record` with the username hard-coded to `"User"`. The stall is then marked visited in `localStorage`.

**Event QR.** The code contains the bare event ID. The scanner opens `/event/<whatever was scanned>`.

### 2.4 What we reuse

- JWT login, `authenticateUser`, `authorizeRoles`, `AuthContext` and the route guards.
- The `Stall` collection as the lasting identity of each place. Its IDs do not change.
- The `Visit` collection, extended with verification fields.
- `Event.layoutImage` as the source floor plan.
- Leaflet for the visitor map; `jsqr` and `qrcode.react` for QR codes.
- Current page routes, so existing links keep working.

---

## 3. Problems found

**How checked.** *Tested* means reproduced on an isolated copy of the server with a throwaway local database. *Read* means found by reading the code. The real database was not touched.

### 3.1 Broken or missing functionality

| # | Problem | Evidence | Fixed in |
|---|---|---|---|
| F1 | The editor sends no auth header, so adding a stall fails with 401 | Tested; `AdminMapeditor.js:143` | Phase 2 |
| F2 | A failed stall delete still disappears from the screen | Read; `AdminMapeditor.js:171-180` | Phase 2 |
| F3 | Uploaded layouts are never displayed in either map | Read | Phase 2 |
| F4 | Every venue is a fixed square with 16 positions | Read | Phases 2-3 |
| F5 | Routes pass through stalls and walls | Read; `VenueMap.jsx:59` | Phases 4-5 |
| F6 | Every review shows the name "User" and there is no star input | Read; `VenueMap.jsx:172` | Phase 6 |
| F7 | `startTime` is in the admin edit form's data but not in the schema, so it is dropped | Tested | Phase 8 |
| F8 | Deleting an event leaves its stalls; deleting a stall leaves its visits | Tested | Phases 2, 6 |
| F9 | The only client test cannot run: Jest cannot resolve `react-router-dom` | Tested | Phase 2 |
| F10 | Seed data can put two places on the same point (one of the nine seeded events did) and uses an unknown type, `game` | Tested | Handled by legacy import, Phase 3 |
| F11 | The scanner treats any QR code as an event ID | Read; `QrScanner.jsx:38` | Phase 6 |

### 3.2 Security and data integrity

| # | Severity | Problem | Evidence | Fixed in |
|---|---|---|---|---|
| S1 | Critical | Database credentials are written in `render.yaml` | Read | **Now, by you**, then Phase 2 |
| S2 | High | Any organizer can add or delete stalls on any event | Tested | Phase 2 |
| S3 | High | Stall names are placed in marker HTML unescaped (stored XSS), while the login token is in `localStorage` | Server accepts it: tested. Browser effect: read | Phase 2 |
| S4 | High | `PUT /api/events/:id` saves any field sent, including `createdBy` | Tested | Phase 2 |
| S5 | High | Uploads accept any file type and size. HTML and SVG containing script are served back as such | Tested | Phase 2 |
| S6 | Medium | Pending events are public through `?all=true`, `?query=` or by ID | Tested | Phase 2 |
| S7 | Medium | Public event responses include the creator's email address | Tested | Phase 2 |
| S8 | Medium | Visits accept any username, a mismatched event ID, and duplicates | Tested | Phase 6 |
| S9 | Medium | Stalls accept a fake event ID, unknown types and out-of-range positions | Tested | Phase 2 |
| S10 | Medium | No login rate limit: 40 wrong passwords in a row were all processed. Sign-up codes have no attempt limit either | Login: tested. Codes: read | Phase 10 |
| S11 | Low | `db.js` logs the first 50 characters of the database URI, which can include the password. `createAdmin.js` prints the admin password | Read | Phase 2 |
| S12 | Low | `sync-env.js` copies all server secrets into `client/.env`. CRA only bundles `REACT_APP_*` values, but the extra copy is unnecessary | Read | Phase 10 |

S4 also matters for correctness. The edit forms send the *whole* event back. Once sessions, pause state and the map pointer live on the event, an old browser tab could overwrite them. The allow-list must land before those fields do.

Closing S6 affects the edit pages: they load events without a login token, so they must start sending one in the same change.

### 3.3 Operational constraints

- **Shared database.** `.env` points to a remote cluster, so running the server locally changes shared data. Development needs its own database name.
- **Deployment config.** `render.yaml` runs `node index.js` from a folder with no `index.js` and does not list `JWT_SECRET`, without which the server exits. Check whether the Render dashboard overrides these.
- **Body size.** `express.json()` defaults to 100 KB. A map with a few hundred stalls can exceed that, so map routes need a larger limit registered *before* the global parser.
- **Module boundary.** CRA blocks imports from outside `client/src`, so server and client cannot easily share source files. Section 9.5 avoids needing to.
- **No indexes** beyond `_id` on stalls, visits or events.
- **`Stall.eventId` is a string**, while `Visit.eventId` is an ObjectId. We leave it as a string: changing the type would hide every existing stall until a migration ran.

---

## 4. Target architecture

```text
Organizer editor (React + SVG)                 Visitor map (Leaflet + same SVG renderer)
   |  draft, validate, publish                    |  map + grid (cached)    |  scans, reviews, chat
   v                                              v                         v
Express routes ---------------------------------------------------- Socket.IO (same HTTP server)
   |                                                                        |
   +--> services: map | navGrid | schedule | visits | reviews | chat <------+
                      |                  |
                      v                  v
                   MongoDB         storage (Cloudinary or disk)
```

**Main choices**

1. **Geometry is the source of truth.** The uploaded image is a tracing layer only. Navigation and rendering never read it.
2. **Draft and published maps are separate.** Organizers edit a draft. Publishing creates a fixed, numbered version and then switches the event to it. Visitors never see half-finished work, and restoring an old version is simple.
3. **One renderer.** A `VenueSvg` component draws the map in both editor preview and visitor view, so they cannot drift apart.
4. **The server builds the grid once, at publish.** The browser downloads it and runs A* locally. Visitor routing puts no load on the server.
5. **REST and sockets call the same services.** Rules for hours, permissions and limits exist in one place.
6. **Old events keep working.** An event with no published map uses the current map view.

**New dependencies**

| Package | Where | Why |
|---|---|---|
| `socket.io`, `socket.io-client` | Server, client | Real-time updates |
| `image-size` | Server | Read image dimensions safely without trusting the client |
| `cloudinary` | Server | Only if D1 is approved |

The editor is custom SVG rather than a Leaflet drawing plug-in. Undo and redo, rotated resizing and overlap checks are simpler when React state owns the shapes.

**Out of scope:** multiple floors, GPS or live positioning, automatic floor-plan recognition, ticketing.

---

## 5. Database schemas

All changes are additive. Existing documents stay valid.

### 5.1 `Event` (extended)

```js
{
  // existing fields unchanged
  timezone: String,                 // IANA name, e.g. "Asia/Kolkata"
  sessions: [{ _id, label: String, opensAt: Date, closesAt: Date }],   // UTC
  interaction: { paused: Boolean, reason: String, changedAt: Date, changedBy: ObjectId },
  qrMode: "static" | "rotating",    // default "static"
  activeMapVersionId: ObjectId,     // null = use the old map view
  imageKeys: [String]               // files stored for this event; select: false, set by the server only
}
// index: { status: 1, createdAt: -1 }, { createdBy: 1, createdAt: -1 }
```

### 5.2 `VenueMapDraft` (new, one per event)

```js
{
  eventId: ObjectId,                // unique
  revision: Number,                 // increases on every save; detects conflicting edits
  basedOnVersion: Number,
  source: { url, width, height, mimeType },   // original pixels
  geometry: Geometry,               // section 8
  updatedBy: ObjectId
}
```

### 5.3 `VenueMapVersion` (new, never edited after creation)

```js
{
  eventId: ObjectId, version: Number,
  source: { ... }, geometry: Geometry,
  nav: {
    cols, rows, cellSize, movement: 4 | 8, builderVersion: Number,
    cells: Buffer,                  // 1 byte per cell
    access: [{ stallId, cell: Number, point: [x, y] }]
  },
  publishedBy: ObjectId, publishedAt: Date
}
// unique index: { eventId: 1, version: 1 }
```

"Published" means `Event.activeMapVersionId` points here. There is no second status field that could disagree.

### 5.4 `Stall` (extended)

```js
{
  // existing: eventId (String), name, type, x, y
  description: String,
  status: "open" | "busy" | "closed",
  statusUpdatedAt: Date,
  archivedAt: Date,                 // removed from the map, history kept
  representatives: [ObjectId],      // users allowed to answer as the stall
  ratingCount: Number, ratingSum: Number,   // average = sum / count
  qrSecret: String,                 // select: false, stripped from all JSON
  qrVersion: Number                 // increase to invalidate printed codes
}
// index: { eventId: 1, archivedAt: 1 }, { representatives: 1 }
```

`x` and `y` continue to be written as 0-100 values, so the existing stalls API still works. New types: `game` and `other`.

### 5.5 `Visit` (extended)

```js
{
  // existing: username, stallId, eventId, feedback, rating, createdAt
  userId: ObjectId,
  sessionId: ObjectId,
  source: "legacy" | "qr",          // missing = legacy
  qrMode: "static" | "rotating",
  verifiedAt: Date
}
// unique: { userId, stallId, sessionId } where source = "qr"
// index: { stallId: 1, createdAt: -1 }, { eventId: 1, verifiedAt: 1 }
```

New visits take `username` from the signed-in account, never from the request.

### 5.6 `Review` (new)

```js
{
  eventId, stallId, userId, visitId: ObjectId,
  userName: String,
  rating: Number,                   // whole number, 1-5
  comment: String,                  // max 1000 characters
  tags: [String],                   // fixed list
  verifiedVisit: true,              // always set by the server
  status: "visible" | "hidden",
  moderation: { by, at, reason },
  reply: { body, by, at },
  editedAt: Date, createdAt: Date, updatedAt: Date
}
// unique: { stallId: 1, userId: 1 }
// index: { stallId: 1, status: 1, _id: -1 }, { eventId: 1, createdAt: -1 }
```

One review per person per stall, editable during opening hours.

Tags: `good_service`, `worth_visiting`, `interesting_products`, `friendly_staff`, `long_queue`, `poor_service`, `out_of_stock`, `hard_to_find`. The last four count as problems in analytics.

Rating totals change by atomic increments based on the review's previous value. A `recalculateStallRatings` script repairs them if the server stops between the two writes.

### 5.7 `ChatMessage` (new)

```js
{
  eventId, stallId, sessionId, userId: ObjectId,
  userName: String,
  senderRole: "attendee" | "representative" | "organizer" | "admin",
  body: String,                     // max 500 characters, plain text
  clientMessageId: String,          // makes retries safe
  status: "visible" | "removed",
  moderation: { by, at, reason },
  createdAt: Date
}
// index: { stallId: 1, _id: -1 }
// unique: { userId: 1, clientMessageId: 1 }
```

### 5.8 Deletion rules

| Action | Result |
|---|---|
| Stall removed from a map and published | `archivedAt` is set. Hidden from the map, closed to writes. Reviews and chat are kept. |
| Old `DELETE /api/stalls/delete/:stallId` | Same: archives instead of deleting |
| Event deleted | Its stalls, visits, reviews, messages, drafts, versions and images are deleted |

---

## 6. API endpoints

**Access levels:** *Public* - anyone, approved events only. *User* - signed in. *Manager* - the event's owner or an admin. *Rep* - a representative of that stall, or a manager.

### 6.1 Map

| Method and path | Access | Purpose |
|---|---|---|
| `GET /api/events/:eventId/map` | Public | Active version: geometry, grid and stall summaries. Uses an ETag. 404 means "use the old map". |
| `GET /api/events/:eventId/map/draft` | Manager | Load the draft; the first call creates one |
| `PUT /api/events/:eventId/map/draft` | Manager | Save with `revision`; 409 if someone else saved first |
| `POST /api/events/:eventId/map/image` | Manager | Upload or replace the floor plan (PNG, JPG, SVG; 10 MB) |
| `POST /api/events/:eventId/map/validate` | Manager | Errors, warnings and a grid preview |
| `POST /api/events/:eventId/map/publish` | Manager | Validate, build the grid, publish; 422 with errors if invalid |
| `GET /api/events/:eventId/map/versions` | Manager | Version history |
| `POST /api/events/:eventId/map/versions/:version/restore` | Manager | Copy an old version into the draft |

### 6.2 Stalls and visits

| Method and path | Access | Purpose |
|---|---|---|
| `GET /api/stalls/:eventId` | Public | **Unchanged**, minus archived stalls |
| `POST /api/stalls/add`, `DELETE /api/stalls/delete/:stallId` | Manager | Kept, with ownership and input checks. Refused with 409 once the event has a published map. |
| `GET /api/stalls/:stallId/details` | Public | Panel data: description, status, rating, latest review |
| `PATCH /api/stalls/:stallId/status` | Rep | Open, busy or closed |
| `PUT /api/stalls/:stallId/representatives` | Manager | Assign by account email |
| `GET /api/stalls/:stallId/qr` | Rep | Current QR payload (static, or rotating with its expiry) |
| `POST /api/stalls/:stallId/qr/reset` | Manager | Invalidate printed codes |
| `POST /api/visits/verify` | User | Body: `{ token }`. The server works out the stall and event. |
| `GET /api/visits/mine?eventId=` | User | Verified visits, replacing `localStorage` |
| `GET /api/visits/feedback/:stallId` | Public | Kept for old feedback, labelled unverified |
| `POST /api/visits/record` | - | Returns 410 from Phase 6 |

### 6.3 Reviews and chat

| Method and path | Access | Purpose |
|---|---|---|
| `GET /api/stalls/:stallId/reviews?before=&limit=` | Public | Visible reviews, newest first |
| `POST /api/stalls/:stallId/reviews` | User + verified visit + open | Create; 409 if one exists |
| `PATCH /api/reviews/:id` | Author + open | Edit |
| `PUT /api/reviews/:id/reply` | Rep | Public reply |
| `PATCH /api/reviews/:id/moderation` | Manager | Hide or show, with a reason |
| `GET /api/stalls/:stallId/messages?before=&after=&limit=` | User | History, and catch-up after reconnecting |
| `DELETE /api/messages/:id` | Author or manager | Marks as removed |

Moderation and replies stay available outside opening hours, because problems must be handled after closing.

### 6.4 Schedule and analytics

| Method and path | Access | Purpose |
|---|---|---|
| `GET /api/events/:eventId/interaction` | Public | Open or closed, reason, next opening, server time |
| `PUT /api/events/:eventId/schedule` | Manager | Timezone and sessions |
| `PUT /api/events/:eventId/interaction/pause` | Manager | Pause or resume |
| `GET /api/events/:eventId/analytics` | Manager | Dashboard figures |

New endpoints return errors as `{ success: false, code, message, details? }`, for example `EVENT_CLOSED`, `VISIT_REQUIRED`, `RATE_LIMITED`. Existing response formats do not change.

---

## 7. Socket.IO events

**Connection.** Attached to the existing HTTP server with the same allowed origins. The client sends its JWT in the handshake, checked by the same function REST uses. Sockets are disconnected when their token expires.

**Rooms.** The server checks every join.

| Room | Receives |
|---|---|
| `event:<id>` | Rating summaries, stall status, open/closed changes, new map version |
| `stall:<id>` | Reviews and chat for one stall |
| `user:<id>` | Personal notices, such as a moderation result |

| Direction | Event | Notes |
|---|---|---|
| Client to server | `event:join`, `event:leave` | Event must be approved |
| Client to server | `stall:join`, `stall:leave` | Stall must exist, belong to that event and not be archived |
| Client to server | `chat:sendMessage` | Acknowledged with the saved message or an error code |
| Server to client | `chat:message`, `chat:messageRemoved` | Stall room |
| Server to client | `review:new`, `review:updated`, `review:hidden` | Stall room |
| Server to client | `stall:ratingUpdated` | Event room, grouped to at most one update per second |
| Server to client | `stall:statusUpdated` | Event room |
| Server to client | `event:interactionState` | Sent on opening, closing, pausing and schedule changes |
| Server to client | `map:published` | Client offers a reload; it does not interrupt navigation |

**Change from the brief:** `review:create` is a REST call, not a socket event. Reviews are infrequent and need detailed validation errors, and a single write path is easier to secure. Other users still see new reviews live.

**Order for every write:** authenticate, load the stall and event from the database, check permission, check opening hours, check the rate limit, validate, **save**, then broadcast.

**Reconnecting.** The client rejoins its rooms and requests messages after the last one it has.

**Rate limits (starting values).** Chat: 1 per second with a burst of 5, and 20 per minute. Reviews: 10 per 10 minutes. QR checks: 20 per minute. Limits are held in memory, which is correct for one server. Running several servers needs a shared store and the Socket.IO Redis adapter.

---

## 8. Coordinates and geometry

### 8.1 Coordinate system

- Origin is top-left; **x goes right, y goes down**, as in the image and in SVG.
- The longer side of the map is always **1000 units**. The other side follows the image's proportions, so a 1600x900 plan becomes 1000 x 562.5.
- Units do not depend on image resolution. Re-uploading the same plan at higher quality does not move anything. Replacing it with different proportions shows a warning.
- A map can also start blank, with proportions chosen by the organizer.
- **Real distance needs calibration.** The organizer draws a line over a known length and enters metres. Without it, the app shows the route but no metres or minutes.

Only one client module, `mapCoords.js`, converts to Leaflet:

```text
lat = height - y        lng = x        bounds = [[0, 0], [height, width]]
```

Leaflet uses `CRS.Simple` with fractional and negative zoom so any proportions fit the screen.

### 8.2 Geometry format

```js
Geometry = {
  schemaVersion: 1,
  width: 1000, height: 562.5,
  metersPerUnit: 0.08 | null,
  nav: { cellSize: 5, clearance: 4, movement: 4 },
  features: [Feature]
}

Feature = {
  id,                       // stable, created by the editor
  kind: "place" | "wall" | "obstacle" | "restricted" | "corridor",
  shape:
      { type: "rect", x, y, w, h, rotation }     // centre point, degrees
    | { type: "polygon", points: [[x, y], ...] }
    | { type: "polyline", points: [[x, y], ...], thickness },
  // places only
  placeType: "stall" | "stage" | "restroom" | "food" | "help" | "entry" | "exit" | "game" | "other",
  label, stallId,
  entrance: { edge: 0, offset: 0.5 }             // which side, and how far along it
}
```

- Rectangles keep their size and rotation so they stay easy to resize. They become polygons for checks and grid building.
- The entrance is stored relative to a side, so it moves with the stall.
- Corridors can be areas or lines with a width.
- **Space is walkable only if a corridor covers it.** Large open halls are one large corridor area.
- Entries and exits are walkable points. All other places are solid.
- Every place keeps a `Stall` document, as today, so IDs for reviews, visits and chat stay stable.

### 8.3 Rendering

`VenueSvg` draws corridors, restricted areas (hatched), walls, obstacles, places, icons and labels from one theme file. The editor uses it directly; the visitor map shows it in a Leaflet `SVGOverlay`. Text is rendered by React and therefore escaped, which removes S3. Small labels are hidden when zoomed out.

### 8.4 Importing old maps

The editor offers to add live stalls that are not in the draft yet. Each becomes a place of about 60x60 units at the same relative position, moved to the nearest free spot if it would overlap, and keeps its stall ID. The organizer adds corridors and entrances before publishing. Nothing changes for visitors until then.

---

## 9. Navigation grid and A*

### 9.1 Building the grid (server, at publish)

1. Default cell size is the longer side divided by 200, giving 5 units. Allowed range: 100-400 cells on the longer side.
2. Mark cells whose centre is inside a corridor as walkable.
3. Mark cells that **touch** any wall, obstacle, restricted area or solid place as blocked. Testing for touch rather than centre stops thin walls from leaking.
4. Block walkable cells closer to an obstacle than the clearance distance.
5. Connect each entrance: move outward from the door to the first walkable cell. The search is limited to the clearance plus three cells and cannot cross another obstacle.

Cell codes: `0` outside, `1` walkable, `2` wall or obstacle, `3` restricted, `4` place, `5` clearance, `6` entry or exit. Only `1` and `6` can be walked on.

### 9.2 Pathfinding (browser)

- Four-direction movement with Manhattan distance by default.
- Eight-direction movement is a per-map option for venues with diagonal corridors. It uses octile distance and never cuts corners.
- Cost is compared as **(steps, then turns)**. The route is always a shortest one; among equals, the one with fewest turns wins, avoiding zig-zags.
- Typed arrays and a binary heap; no library.
- Unreachable destinations return a specific result, not an empty line.

**Prototype result (Phase 1, throwaway code, four directions, desktop Node).** It matched breadth-first search on all 2,000 random grids, including 358 with no route.

| Grid | Blocks | Median | 95th percentile | Corner to corner |
|---|---|---|---|---|
| 200 x 200 | 192 | 0.8 ms | 3.0 ms | 1.6 ms |
| 400 x 400 | 792 | 3.2 ms | 8.2 ms | 17.0 ms |

Phones will be slower; measure in Phase 5. Move it to a Web Worker only if a real phone needs it.

### 9.3 From path to route

- The route starts and ends at doors, never at stall centres.
- Straight runs are merged, then converted to map units.
- Distance is the length of the drawn line times `metersPerUnit`. Time assumes 1.2 m/s and is labelled an estimate.
- Turns come from the change in direction between segments, with nearby places as landmarks: "Turn left after Food Court".
- Starting points: the main entry, any chosen place, or the stall whose QR was just scanned.
- One route is shown. Alternatives are not planned; several near-identical grid routes would add little.

### 9.4 Validation before publishing

| Level | Checks |
|---|---|
| **Error** (blocks publishing) | No entry point; invalid or out-of-bounds coordinates; self-crossing polygons; overlapping places; place without an entrance; entrance not reaching a corridor; destination not reachable from any entry; duplicate or empty names |
| **Warning** | Disconnected walkable areas; corridor narrower than two cells after clearance; obstacle covering part of a corridor; no exit; no distance calibration |

Shapes that only share an edge do not count as overlapping. Every message includes the feature ID, and clicking it selects that shape in the editor.

### 9.5 Where the code lives

| Module | Job |
|---|---|
| `server/services/map/draftGeometry.js` | Check and clean shapes sent by the editor (Phase 3) |
| `server/services/map/geometry.js` | Shapes to polygons, intersection, overlap (Phase 4) |
| `server/services/map/navGrid.js` | Build the grid, connect entrances, check reachability |
| `server/services/map/validateMap.js` | All rules in 9.4 |
| `client/src/features/map/nav/` | `gridCodec.js`, `astar.js`, `route.js`, `instructions.js` |

The server only needs reachability (a flood fill), so A* exists only in the client. The editor has its own small overlap check for instant feedback; the server's answer is final. Shared JSON examples test that both agree.

**Caching.** Published versions never change, so the response is cached by version. Publishing changes the ETag. `builderVersion` allows old grids to be rebuilt if the algorithm changes.

---

## 10. Scheduling and access rules

### 10.1 When interaction is open

One function, `getInteractionState(event, now)`, decides. It uses server time.

```text
event not approved                  -> closed (NOT_APPROVED)
paused by organizer                 -> closed (PAUSED)
no sessions set                     -> closed (NO_SCHEDULE)
opensAt <= now < closesAt           -> open
otherwise                           -> closed (OUTSIDE_HOURS), with the next opening if any
```

- Organizers enter local times. The server converts them to UTC using the event's timezone and rejects times that do not exist because of daylight saving.
- Sessions must end after they start and must not overlap. A session may run past midnight.
- **Every write reloads the event and checks again.** A user who connected before closing is refused after it.
- A timer sends `event:interactionState` at each boundary so screens update by themselves. It is for display only; if it fails, writes are still refused. Timers are rebuilt at startup and after schedule changes.

### 10.2 Permissions

| Action | Event open | Event closed or paused |
|---|---|---|
| Read reviews and ratings | Anyone | Anyone |
| Read chat history | Signed-in users | Signed-in users |
| Verify a visit | Signed-in users | No |
| Create a review | After a verified visit | No |
| Edit own review | Yes | No |
| Send chat | Signed-in users | No, including representatives and organizers |
| Reply to reviews, moderate, set stall status | Rep or manager, per section 6 | Same |

### 10.3 Chat: one room or one per day?

**Recommendation: one permanent room per stall, with each message stamped with its session.**

| Option | Result |
|---|---|
| One endless list | Simple, but yesterday's "long queue" looks current |
| Separate room per day | Clean, but useful answers disappear and there is more to manage |
| **One room, grouped by session** | Opens on the current session with day dividers; earlier days load on scrolling |

Messages are kept until the event is deleted. Automatic expiry can be added later.

### 10.4 QR verification

- Each stall has its own random secret, which never leaves the server. The QR holds a link: `<site>/visit/<stallId>.<token>`. A normal phone camera can open it.
- **Static:** the token is an HMAC of the stall and `qrVersion`. Resetting increases the version.
- **Rotating:** the token also includes a 30-second time step. The current and previous steps are accepted.
- Visits are accepted only during opening hours, once per person, stall and session.
- If the person is not signed in, the app keeps the link and returns to it after sign-in.
- Existing event QR codes (a bare event ID) still work.

**Limit to be clear about:** a static code proves that someone *has the code*, not that they are there. A photo of it can be shared. Opening hours, sign-in, reset and rate limits reduce abuse but do not prevent it. Rotating mode makes sharing much harder.

### 10.5 Live activity

The app will not claim to know crowd size. It shows two labelled facts:

- **"12 check-ins in the last 30 minutes"**, counted from verified QR scans.
- **"Busy, set by stall staff 5 min ago"**, with its age. It fades after 60 minutes.

---

## 11. Phase checklist

Phases follow the order in the brief, with one dependency change: the **server-side opening-hours check is built at the start of Phase 6**, so reviews and chat are never released without it. Phase 8 adds the schedule screens, automatic switching and pausing.

```text
Phase 2 -> 3 -> 4 -> 5 -------------------------> 10
                \-> 6 (needs hours check) -> 7 -> 8 -> 9 -/
```

### Phase 1: Analysis and plan
- [x] Read the client, server, models, routes, documents and configuration
- [x] Reproduce suspected backend faults on an isolated copy
- [x] Record a baseline: the client builds with 3 lint warnings; the client test suite fails
- [x] Prototype the A* cost model
- [x] Plan approved, with D1-D6 decided

### Phase 2: Secure base, dynamic layout and editor shell

*2a. Fix the base first*
- [x] Test setup for server and client (section 12)
- [x] `requireEventManager` middleware; ownership and input checks on stall routes (S2, S9)
- [x] Allow-list for event updates (S4)
- [x] Hide pending events and creator emails; edit pages send the login token (S6, S7)
- [x] Upload limits: type checked from file content, size, safe filename, protective headers (S5)
- [x] Editor sends the login token; failed deletes are reported (F1, F2)
- [x] Escape names in the old marker HTML (S3)
- [x] Remove credentials from `render.yaml` and logs (S1, S11)

*2b. Layout*
- [x] Storage module (D1) and image dimensions
- [x] `VenueMapDraft` and draft and image endpoints
- [x] Editor shell: image layer with correct proportions, zoom, pan, opacity
- [x] Editor loads by event ID, without `?layout=`
- [x] Deleting an event removes its stalls and draft

**Files:** `server/{index.js, middleware/*, models/event.js, controllers/{event,stall}*, routes/*, config/db.js}`; new `server/{models/venueMapDraft.js, services/storage/, routes/mapRoutes.js, controllers/mapController.js}`; `client/src/pages/{AdminMapeditor.js, AdminEditEvent.jsx, OrganizerEditEvent.jsx}`, `client/src/components/VenueMap.jsx`; new `client/src/features/map/`

### Phase 3: Structured geometry
- [x] Draw, select, move, resize, rotate and delete; rectangles, polygons and lines
- [x] Places, walls, obstacles, corridors, restricted areas, entrances
- [x] Undo and redo; autosave with conflict handling
- [x] Overlap prevention, snapping, distance calibration
- [x] `VenueSvg` renderer and preview
- [x] Import of old stalls

**Files:** `client/src/features/map/{editor/, render/, mapCoords.js}`; `server/services/map/draftGeometry.js`

### Phase 4: Grid, validation, publishing, A*
- [x] Grid builder and entrance connection
- [x] Validation with clickable errors
- [x] `VenueMapVersion`, publish, history, restore
- [x] A*, route and instruction modules
- [x] Grid preview in the editor

**Files:** `server/services/map/{navGrid,validateMap,publish}.js`, `server/models/venueMapVersion.js`; `client/src/features/map/nav/`

### Phase 5: Visitor map and navigation
- [x] Published map in Leaflet; old map view when none is published
- [x] From then on, publishing archives stalls missing from the map, and the old add and delete stall routes are refused for published events
- [x] Search, start and destination selection
- [x] Route with arrows, distance, time and instructions
- [x] Clear message when no route exists; loading, empty and error states
- [x] Stall details panel, replacing the popup
- [x] Usable at phone width
- [ ] Route time measured on a real phone

**Files:** `client/src/components/VenueMap.jsx` (becomes a switch between old and new), new `client/src/features/map/visitor/`, `client/src/pages/{EventMap,Eventdetails}.jsx`

### Phase 6: Verified visits and reviews
- [ ] `getInteractionState` and the server-side hours check, with the schedule endpoint
- [ ] QR creation, print page, reset, rotating mode
- [ ] Scanner understands stall and event codes; return after sign-in
- [ ] Visits saved on the server; "visited" no longer taken from `localStorage`
- [ ] Create, edit and list reviews; rating totals and repair script
- [ ] Old feedback shown as unverified; old write endpoint returns 410 (D4)

**Files:** `server/models/{event,Visit,review,stall}.js`, `server/services/{schedule,qr,visits,reviews}.js`; `client/src/pages/QrScanner.jsx`, new `client/src/features/{visits,reviews}/`

### Phase 7: Real-time and chat
- [ ] Socket.IO server with login, room checks and token expiry
- [ ] Client socket provider with reconnect and catch-up
- [ ] Chat: send, history, paging, removal, rate limits
- [ ] Stall representatives
- [ ] Live reviews and ratings

**Files:** `server/index.js`, new `server/realtime/`, `server/models/chatMessage.js`, `server/services/chat.js`; new `client/src/features/{realtime,chat}/`

### Phase 8: Opening hours
- [ ] Schedule editor in the create and edit pages, with timezone
- [ ] Pause and resume
- [ ] Automatic open and close on screen
- [ ] Closed messages with the next opening time
- [ ] Event listing uses sessions when present

### Phase 9: Live ratings and analytics
- [ ] Ratings, status and recent check-ins on the map
- [ ] Dashboard: most visited, highest and lowest rated, counts, averages, reported problems, busy hours in event time
- [ ] Highest and lowest lists need at least 5 reviews; empty states otherwise
- [ ] Review replies and moderation screens

### Phase 10: Integration, security, performance
- [ ] Full organizer and attendee journeys in a browser
- [ ] Login and sign-up code rate limits (S10)
- [x] Only `REACT_APP_*` copied to the client (S12), done early in the security follow-up
- [ ] Load test: 300 stalls, 500 sockets
- [ ] Query plans checked for all list endpoints
- [ ] Old events rechecked; README and older documents corrected

---

## 12. Testing strategy

**Safety rule.** Tests use `TEST_MONGODB_URI`, default `mongodb://127.0.0.1:27017/wahap_test`, and **refuse to run against a non-local host**. No test may read the project's `.env`.

| Level | Tool | Covers |
|---|---|---|
| Server units | Built-in `node:test` | Geometry, grid, validation, schedule, QR tokens |
| Server API | `node:test` + local MongoDB | Permissions, limits, indexes, every case in section 3.2 |
| Sockets | `node:test` + `socket.io-client` | Joins, two clients, closing while connected, reconnecting |
| Client units | CRA Jest | A*, grid decoding, instructions, coordinates, editor undo |
| Client screens | Testing Library | Panel, review form, closed states |
| Whole system | Real browser | The two main journeys, phone width included |

`npm test` in the client first needs a Jest `moduleNameMapper` entry for `react-router-dom` (F9).

**Cases that must exist**

- *Coordinates:* tall, wide and square images; same position in editor and visitor map.
- *Grid:* thin and diagonal walls do not leak; rotated stalls; narrow corridors; blocked entrances.
- *A\*:* same length as breadth-first search on random grids; no blocked cells; no corner cutting; same start and end; unreachable.
- *Hours:* exact opening and closing moments; past midnight; gap between days; pause; daylight-saving changes; chat sent just after closing on an open connection.
- *Reviews:* two simultaneous submissions create one review; totals correct after create, edit, hide and show.
- *QR:* altered, expired, reset, wrong stall, repeated scan.
- *Compatibility:* an old event with no map version, no sessions and old feedback still opens.

**End of every phase:** server tests, client tests, client build, one old event checked by hand, this file updated.

---

## 13. Phase log

### Phase 1 - 2026-12-23

- **Done:** repository analysis, fault reproduction, baseline, A* prototype, this plan.
- **Checked:** faults marked *Tested* in section 3 ran on a copy of the server with a temporary local database. The client build passed with its output outside the repository.
- **Not checked:** the script-injection effect in a browser (S3), the live Render configuration, and the contents of the shared database.
- **Application code changed:** none.
- **Next:** decisions D1-D6, then Phase 2a.

### Phase 2 - 2026-12-23

**Done**

- Server: ownership checks, event field allow-list, hidden pending events, upload content checks, safe file serving, JSON error handler, Cloudinary/disk storage, map draft and image endpoints, cleanup when an event is deleted. The app is now built in `server/app.js`; `index.js` only starts it.
- Client: the map page has two tabs. "Live map" is the old marker editor, now able to save. "Floor plan (draft)" uploads or links an image and shows it with correct proportions, zoom, pan and visibility.

**Checked**

- Server: 22 tests pass (`npm test` in `server/`, needs a local MongoDB).
- Client: 11 tests pass; the build passes with the same 3 lint warnings as before.
- Real browser (Edge, temporary local database): add a stall, upload a 1600x600 plan, zoom, drag, phone width, visitor map, edit page of a pending event. A stall named with an `<img onerror>` tag appears as text and does not run.

**Not checked**

- A real Cloudinary account. The upload code is tested only with Cloudinary's network calls replaced.
- Pinch zoom on a real touch screen.
- The live Render deployment and the shared database.

**Learned**

- Events stored without a `status` load as `pending`, because Mongoose fills in the default. Use `isPublicEvent()` rather than comparing `status` directly.
- `PUT .../map/draft` accepts only the map's proportions and refuses shapes with 422 until Phase 3 adds their validation.
- Replacing a floor plan keeps the old file until the event is deleted, because published versions (Phase 4) may refer to it.
- The client and server must be deployed together: an old client cannot open pending events.

**Still open:** S1. The owner reported changing the database password on 2026-12-23, but the local `.env` still held the old, guessable one when checked afterwards. Confirm both the database in `.env` and the one formerly in `render.yaml`.

### Security follow-up - 2026-12-23

- `JWT_SECRET` has no default. All signing and verification goes through `server/services/jwt.js`, which refuses missing, short or placeholder values. Use it for the Socket.IO handshake in Phase 7.
- Admin accounts have no default password. See `server/services/adminAccounts.js`, `npm run admin:create` and `npm run admin:reset-password`.
- `User.passwordChangedAt` makes older login tokens invalid after a reset.
- `client/sync-env.js` copies only `REACT_APP_*` values (S12).
- Covered by `server/test/secrets.test.js`.

### Phase 3 - 2026-12-23

**Done**

- Editor: places, corridors, walls, obstacles and restricted areas, drawn as rectangles, free shapes or lines. Select, move, resize, rotate, duplicate, delete, edit corners, entrance side and position, keyboard control, snapping, undo and redo, distance scale, preview.
- New overlaps between places are refused. Overlaps that came from an older map are listed under "To fix" instead, so they can be corrected gradually.
- Autosave one second after a change, one request at a time. If someone else saved first, the user chooses which version to keep.
- `VenueSvg` draws both the editor and the preview. The visitor map will use it in Phase 5.
- Server: every shape is checked and only known fields are stored. A place can link only to a stall of the same event, and each stall only once.

**Changed from the original plan**

- Old stalls are added with a button, not automatically. It is visible, can be undone, and also picks up stalls added to the live map later.
- The server's own overlap check moves to Phase 4, where publishing needs it. Until then the server accepts overlapping drafts.

**Checked**

- Server: 35 tests pass. Client: 45 tests pass. The build has only the 3 older lint warnings.
- Overlap detection compared with area sampling on 300 random pairs of rotated rectangles.
- Real browser with real mouse and keyboard input: the whole editor, saving, reloading, a conflict, tab switching and phone width.

**Not checked:** drawing with fingers on a real phone, and very large maps (hundreds of shapes) in the browser.

### Phase 4 - 2026-12-23

**Done**

- Server: overlap rules, navigation grid, map checks, publishing, version history, restore, and the public `GET /map` with an ETag. Publishing gives every new place a stall record; repeating it never creates duplicates.
- Client: A* (four- and eight-way), door-to-door routes, distance, time and directions. The editor can check, publish, restore, show the walkable area and try routes.
- Route settings per map: grid detail, distance from walls, diagonal walking. They are saved in `geometry.nav`.

**Also done, outside the phase**

- Admin dashboard redesigned, with the site header and footer. It lists past events too.
- Header links follow the signed-in role. A login change in one tab now updates the others.
- Organizer edit and map pages open only for the event's own organizer or an admin. The server already enforced this.
- Edit forms gained duration and entry type.

**Changed from the original plan**

- The visitor map still shows the old stalls, so publishing does not archive or move them yet. That switches on in Phase 5, together with the new visitor map.
- An obstacle inside a corridor is not a warning, because pillars are normal. A corridor that is cut off, or covered by a place, is.

**Checked**

- Server: 48 tests. The editor and server gave the same overlap answer for 2,000 random pairs. A map with 400 stalls on a 400x400 grid was checked in about 0.6 seconds.
- Client: 58 tests. A* matched an independent shortest-path calculation on 600 random grids.
- Real browser: check, route, publish, preview, both dashboards and phone width.

**Not checked:** route speed on a real phone.

### Phase 5 - 2026-12-23

**Done**

- `VenueMap` loads the published map and shows it on the event page, the full-screen map and the organizer's "Live map" tab. Events without one still use `LegacyVenueMap`.
- Visitors can search places, tap them on the map, see details and comments, choose a start and destination, and follow a route with arrows, distance, time and directions.
- Publishing now controls the public stall list: stalls missing from the map are archived, and return with the same ID if restored. The old add and delete stall routes answer 409 for published events.

**Checked:** 49 server tests and 64 client tests; a real browser at desktop and phone width.

**Not checked:** a real phone.

**Note:** comments still use the old, unverified visit route. Phase 6 replaces it.
