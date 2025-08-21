# Smart Courier Box — Project Prompt and Engineering Guide

This prompt file captures the project context, architecture, conventions, and the instructions established during this session so future assistants and contributors can work consistently.

## Project context
- Monorepo layout: static web in `public/`, Express API in `server/`, Vercel entry in `api/`, simulators in `sim/` and `apps/`.
- Backend: Node.js + Express 5, Firebase Admin SDK, Firestore, EmailJS, QRCode, dotenv.
- Frontend: Static HTML/JS, Firebase Web SDK (compat), shared modules `public/js/auth.js` and `public/js/nav.js`.
- Deployment: Vercel (`api/index.js` exports the Express app; `vercel.json` routes to it).
- Tests: Jest smoke tests under `server/src/__tests__/`.

## Security and auth
- All sensitive API routes are protected with middleware from `server/src/middleware/auth.js`:
  - `verifyAuth`: requires `Authorization: Bearer <ID_TOKEN>` (Firebase ID token). In dev without Admin creds, optional env `ALLOW_DEV_INSECURE_AUTH=1` permits unsigned decode (never in prod).
  - `requireRole(role)`: caller must have role or be admin.
  - `requireSelfOrAdmin(getTarget)`: allows access if caller is admin, or target matches caller UID/email (case-insensitive).
- Roles are read from `users/{uid}.role` (default `user`).
- Emails are compared and stored in lowercase. Always lowercase on read/write and when building URLs.

## Key API behaviors
- GET `/api/firebase-config`: returns Firebase Web SDK config from env.
- Profile
  - GET `/api/profile/:email` (protected): look up by lowercase email in `users` and return profile.
  - POST `/api/profile/:email` (protected): update/upsert profile.
    - If a doc for email exists → write to that UID.
    - If none exists and caller’s email matches target → self-upsert under caller UID.
    - If admin targets another email → resolve UID via Admin SDK and write.
    - Else → 404 with diagnostic details `{ targetEmail, callerEmail, hasCallerUid, isAdmin }`.
  - Timestamps are set via a safe `serverTimestamp()` helper that falls back to ISO string in dev.
- History
  - GET `/api/history/:email` (protected): resolve UID by email, return parcel history.
  - POST `/api/history/:email` (protected): add parcel with `recipientId`.
- Boxes/Areas/Parcels: Admin-protected creation and updates; parcel serial normalization; area lookups by `areaId`.

## Frontend conventions
- Use `public/js/auth.js` for Firebase init, token retrieval, and redirect-with-return.
  - `Auth.requireAuth({ back?: string, timeoutMs?: number })` to guard pages.
  - `Auth.getToken()` to include `Authorization: Bearer <token>` in fetches.
  - `Auth.postLoginNav()` returns the user to `?redirect=...` or a stored return path; no implicit Home→Profile redirect.
- Use `public/js/nav.js` to inject a consistent sticky navbar and wrap content in a unified frame with `#clientArea` and `#clientInner`.
  - Home page shows full menu; remove legacy Home button from other pages.
  - Each page may define a distinct background via CSS variable `--page-bg`.
- Profile page
  - Build profile endpoints with `encodeURIComponent(lowercaseEmail)`. Show detailed error text surfaced from server JSON.

## Environment
- Firebase Web SDK: `API_KEY, AUTH_DOMAIN, PROJECT_ID, STORAGE_BUCKET, MESSAGING_SENDER_ID, APP_ID, MEASUREMENT_ID`.
- Firebase Admin SDK: `PROJECT_ID, CLIENT_EMAIL, PRIVATE_KEY` (plus optional `PRIVATE_KEY_ID, CLIENT_ID`). Private key may require `\n` → real newlines.
- Dev-only toggles: `ALLOW_DEV_INSECURE_AUTH=1` (only for local unblock), `DEBUG_ENV=1` (verbose admin env logging).
- CORS: optional allowlist via `CORS_ORIGINS` (comma-separated).

## Coding guidelines
- Preserve existing style and public APIs; make the smallest viable change.
- Emails: always lowercase for storage, comparison, and URL params.
- Timestamps: use `serverTimestamp()` helper; don’t call `admin.firestore.FieldValue` directly in call sites.
- Route protection: apply `verifyAuth` then `requireSelfOrAdmin`/`requireRole` as appropriate.
- Client fetches: always include `Authorization: Bearer <ID_TOKEN>`.
- Avoid redirect loops: rely on `Auth.postLoginNav()` and only redirect when a return target exists.
- Prefer adding or updating minimal Jest tests for new public behavior. Keep tests fast.
- When changing endpoints, update README and add small smoke tests.

## How to add a new protected API route (example)
- Server:
  - `app.get('/api/foo', verifyAuth, requireRole('admin'), handler)` for admin-only routes.
  - `app.get('/api/bar/:email', verifyAuth, requireSelfOrAdmin(req => req.params.email), handler)` for self-or-admin routes.
- Client:
  - `const token = await Auth.getToken(); fetch('/api/foo', { headers: { Authorization: 'Bearer ' + token }})`.

## Deployment
- Vercel: `api/index.js` exports the Express app so the same code runs locally and on Vercel. Configure env variables in Vercel dashboard. Ensure dev-only flags are disabled in prod.

## Testing
- Run server tests from repo root:
  - `npm --prefix server test`
- Add smoke tests for new endpoints in `server/src/__tests__/` (use Supertest with the exported app).

## Troubleshooting
- Profile save 404:
  - Ensure URL email equals signed-in email (case-insensitive) or caller is admin.
  - Confirm `Authorization` header is present and valid.
  - Check server response JSON details and server logs.
- Firebase “No Firebase App”: ensure `/api/firebase-config` returns values and the Firebase SDK is loaded before `Auth.init()`.
- Redirect loops: use `Auth.postLoginNav()` and avoid default redirects from Home without `?redirect`.

---

Use this file as the system prompt/context for AI assistants working in this repo so they follow the same security, UI, and coding patterns established here.
