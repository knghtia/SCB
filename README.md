# Smart Courier Box (SCB)

The **Smart Courier Box (SCB)** is a secure, semi-automated delivery system designed to prevent parcel theft and misplacement. It enables safe and convenient package deliveries that users can access at their convenience via a web interface.

For AI assistants and contributors: see `docs/SCB-AI-PROMPT.md` for the consolidated project prompt and engineering guide.

## Features

- 📦 Secure and contactless parcel delivery
- 🔒 Firebase-based authentication and role-based access control (admin/user)
- 🌐 Real-time status updates and notifications
- 📱 Responsive and user-friendly web application

## Team Members

Riley Baxter
Xu Zhang
Peiyuan Li
Troy Meredith
Marlon Gao
Jiahe Teng

## Repository layout

- `server/` - Express server and API (exports an Express `app` from `server/src/index.js`).
- `api/` - Vercel serverless entry that mounts the Express app (`api/index.js`).
- `public/` - Static frontend files (moved from `client/public`).
- `sim/` - Simulator app and assets (`sim/public`).

## What’s new

- Real auth: All sensitive API endpoints now require a Firebase ID token via `Authorization: Bearer <token>`.
- Roles: Admin-only routes added (boxes/areas/report). Role is read from Firestore `users/{uid}.role` (`admin` or default `user`).
- Client init: Frontend initializes Firebase Web SDK using a safe config endpoint at `GET /api/firebase-config`.
- Safer CORS: Optional allowlist via `CORS_ORIGINS` env (comma-separated). Wildcard with credentials is avoided.
- Deprecated: Server-side `/login` is removed (now returns 410). Use Firebase client SDK to sign in.
- No-op `/logout`: Returns success; client signs out via Firebase SDK.
- Pages updated: `public/register.html` (Home), `profile.html`, `admin.html`, `history.html`, and `index.html` now fetch with ID tokens.

## Environment setup

Create a `.env` in the project root (do NOT commit it).

Required server (Admin SDK) credentials:

- `PROJECT_ID`
- `CLIENT_EMAIL` (or `client_email`)
- `PRIVATE_KEY` (or `private_key`) — keep literal newlines or escape with `\n`
- Optional: `PRIVATE_KEY_ID`, `CLIENT_ID`

Required client (Web SDK) config used by `/api/firebase-config`:

- `API_KEY`
- `AUTH_DOMAIN`
- `PROJECT_ID`
- `STORAGE_BUCKET`
- `MESSAGING_SENDER_ID`
- `APP_ID`
- Optional: `MEASUREMENT_ID`

Other:

- `PUBLICKEY` — EmailJS public key (used by `/api/email-key`).
- `CORS_ORIGINS` — Comma-separated allowlist of origins (e.g. `https://smart-courier-box.vercel.app,http://localhost:8080`).

## Quick start (development)

1) Place your `.env` file in the project root with the variables listed above.

2) Install server dependencies and start the development server (bash/zsh):

```bash
npm --prefix server install
npm --prefix server run dev
```

The server serves static content from the repo-root `public/` directory and exposes API endpoints under `/api` and a health endpoint at `/health`.

## Simulator (sim/)

Run the delivery box simulator (static site under `sim/public`) and open the UI:

1) Start from the repo root (runs in the `sim` folder):

```zsh
npm --prefix sim start
```

2) Open the printed URL and navigate to `/sim.html` (e.g., `http://localhost:3000/sim.html`).

If the default port is busy, use an explicit port:

```zsh
npx http-server sim/public -p 5500
# or
npx serve sim/public -l 5500
```

Notes:
- Use Chrome/Edge and allow camera access for QR scanning (localhost is permitted for getUserMedia).
- The simulator page is `sim/public/sim.html`; assets and sounds load from the same folder.

## Authentication and roles

- Sign in on `/home` (the Home page) using Firebase Email/Password. The frontend uses the Firebase Web SDK and automatically attaches the ID token to API requests.
- Admin features (in `/admin`) require `users/{uid}.role` to be `admin` in Firestore. You can set this manually in Firestore for your admin user.
- For external callers, send `Authorization: Bearer <idToken>` with each API request.

Client-safe Firebase config is provided by:

- `GET /api/firebase-config` → returns only the Web SDK config from environment variables.

Deprecated endpoints:

- `POST /login` → 410 Gone (use Firebase client SDK instead)
- `POST /logout` → Always returns `{ success: true }` (client should sign out via Firebase)

## API protection summary

- `GET /api/profile/:email` and `POST /api/profile/:email` → Auth required; self or admin.
- `POST /api/profile/:uid` → Auth required; self or admin.
- `GET /api/history/:email` and `POST /api/history/:email` → Auth required; self or admin.
- `GET /api/history/:uid` and `POST /api/history/:uid` → Auth required; self or admin.
- `GET /api/boxes` → Auth required.
- `POST /api/boxes`, `DELETE /api/boxes/:id` → Admin only.
- `POST /api/areas` → Admin only.
- `POST /api/boxes/report` → Admin only.
- `GET /api/parcels` and `POST /api/parcels` → Auth required.

## Testing

Run server tests (NODE_ENV=test enables a lightweight Firebase Admin mock for tests):

```bash
NODE_ENV=test npm --prefix server test
```

## Production deployment (Vercel)

This repo is configured to deploy on Vercel with serverless functions and static hosting. Important notes:

- Vercel uses `api/index.js` as the serverless handler. It imports and exports the Express app from `server/src/index.js`.

To deploy:

1. Push your branch to the repo connected to your Vercel project.
2. Add the required environment variables via Vercel dashboard (Project Settings -> Environment Variables). For `PRIVATE_KEY`, paste the multi-line key exactly as provided by Google Cloud service account JSON.
3. Vercel will build and route `/api/*` to the serverless function and serve static files from `public/`.

## Local emulation

Use the Vercel CLI to emulate functions locally:

```bash
npx vercel dev
```

Run server tests:

```bash
NODE_ENV=test npm --prefix server test
```

### Troubleshooting

- Error: Firebase: Error (auth/invalid-api-key)
	- Ensure all client Web SDK variables are present in `.env` (API_KEY, AUTH_DOMAIN, PROJECT_ID, STORAGE_BUCKET, MESSAGING_SENDER_ID, APP_ID). These are returned by `/api/firebase-config` and used by the browser.

## Security

- Never commit service account JSON or `.env*` files. If a key was committed, rotate it immediately in Google Cloud and update the new values in your deployment environment variables.
- `.vercel/` and build artifacts (like `.next/`) shouldn’t be committed. Clean them locally and ensure `.gitignore` prevents re-adding.
	- Restart your dev server after adding/changing env vars.

- Warning: Firebase admin env variables missing; continuing with a mock admin
	- Provide Admin SDK credentials in `.env` (PROJECT_ID, CLIENT_EMAIL, PRIVATE_KEY). This enables real verification of ID tokens and Firestore access.
	- In test mode (NODE_ENV=test) a mock is expected; the warning won’t appear during tests.
