# Deploying WAHAP on Render

Two services from this repository: the API (`server/`) as a Web Service and the website (`client/`) as a Static Site. The database stays on MongoDB Atlas.

Never write secret values in this file, in `render.yaml` or anywhere else in the repository.

## Before you start

- **Cloudinary account.** Render's free disk is wiped on every restart, deploy and spin-down. Without Cloudinary, uploaded images disappear.
- **Brevo account** (or another email provider), with a verified sender address. Sign-up does not work without email. Render's free plan blocks ports 25, 465 and 587, so Gmail cannot send codes from it; Brevo's API key avoids those ports.
- **Latest code on GitHub.**

## 1. API: Web Service

| Setting | Value |
|---|---|
| Branch | `main` |
| Root Directory | `server` |
| Runtime | Node |
| Build Command | `npm ci` |
| Start Command | `node index.js` |
| Health Check Path | `/healthz` |

Do not use `npm start` here: it first runs a script meant for local development.

| Variable | Value |
|---|---|
| `NODE_VERSION` | `24.11.1` |
| `NODE_ENV` | `production` |
| `MONGODB_URI` | Atlas connection string, including the database name |
| `JWT_SECRET` | New random value, 32 characters or more, not the one from your computer |
| `FRONTEND_URL` | The website's address, from step 2 |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | From the Cloudinary dashboard |
| `BREVO_API_KEY` | From Brevo, under SMTP & API, API keys |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Only for another provider instead of the Brevo key; port `2525` |
| `SMTP_FROM` | A sender address verified with that provider |

Do not set `PORT`; Render handles it. Do not set `ADMIN_PASSWORD` if the database already has an admin.

## 2. Website: Static Site

| Setting | Value |
|---|---|
| Branch | `main` |
| Root Directory | `client` |
| Build Command | `npm ci && npm run build` |
| Publish Directory | `build` |

| Variable | Value |
|---|---|
| `NODE_VERSION` | `24.11.1` |
| `REACT_APP_API_URL` | The API's address, e.g. `https://wahap-server.onrender.com` |

Everything starting with `REACT_APP_` is public. It is built into the site, so redeploy after changing it.

Under **Redirects/Rewrites**, add: source `/*`, destination `/index.html`, action **Rewrite**. Without it, refreshing any page except the home page shows "Not Found".

## 3. Connect the two

Set `FRONTEND_URL` on the API to the website's address and save. The API restarts. Several addresses can be separated by commas.

## 4. MongoDB Atlas

Open the API service in Render, choose **Connect**, then **Outbound**, and copy the IP ranges. In Atlas, add each one under **Network Access**. Render shares these ranges between customers, so a strong database password still matters.

## 5. Check

1. `https://<api>/healthz` shows `{"status":"ok"}`.
2. The API's logs show no lines starting with a warning sign, apart from "Root .env file not found", which is normal.
3. The website lists events. Open one and refresh the page.
4. Sign up with a new email address and receive the code. If the site says the code could not be sent, the API's log has a line starting with "Sign-up code not sent:" that gives the reason.
5. As an organizer, upload a floor plan, restart the API, and check that the image is still there.

## Good to know

- The free API sleeps after 15 minutes without visitors. The next visit takes about a minute.
- Images uploaded before Cloudinary was set up exist only on the computer they were uploaded from.
- `render.yaml` describes the same setup for Render Blueprints. It is not used when services are created by hand.
