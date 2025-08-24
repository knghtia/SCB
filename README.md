## Smart Courier Box (SCB)

A secure, web-based parcel delivery box. Firebase auth protects APIs; an Express server serves the UI and endpoints; a simple simulator demonstrates the flow.

For deeper context, see `docs/SCB-AI-PROMPT.md`.

## Quick start

Prerequisites
- Node.js 18+
- A Firebase project (Web SDK config) and a Service Account (Admin SDK)

1) Create `.env` at the repo root (do NOT commit):
- Admin SDK (server): PROJECT_ID, CLIENT_EMAIL, PRIVATE_KEY (use \n for newlines), optional PRIVATE_KEY_ID, CLIENT_ID
- Web SDK (client): API_KEY, AUTH_DOMAIN, PROJECT_ID, STORAGE_BUCKET, MESSAGING_SENDER_ID, APP_ID, optional MEASUREMENT_ID
- Misc: PUBLICKEY (EmailJS), CORS_ORIGINS (comma-separated allowed origins)

2) Install and run the server

```zsh
npm run install:server
npm run devStart
```

Alternatively:

```zsh
npm --prefix server install
npm --prefix server run dev
```

Open:
- App home: http://localhost:8080/home
- Admin page: http://localhost:8080/admin
- Health check: http://localhost:8080/health

Sign in using Firebase Email/Password on the Home page. All API calls require `Authorization: Bearer <idToken>`.

## Simulator

Run the static simulator from the repo root:

```zsh
npm --prefix sim start
```

Then open the printed URL and navigate to `/sim.html` (e.g. http://localhost:3000/sim.html). Allow camera access for QR scanning.

## Testing

```zsh
NODE_ENV=test npm --prefix server test
```

## Deploy (Vercel)

- Vercel uses `api/index.js` to export the Express app and serves static files from `public/`.
- Configure all `.env` vars in Vercel Project Settings (paste the full multi-line PRIVATE_KEY with newlines).

Local emulation (optional):

```zsh
npx vercel dev
```

## API (at a glance)

- Auth required unless noted; send `Authorization: Bearer <idToken>`
- Client config: GET `/api/firebase-config`
- Profiles: GET/POST `/api/profile/:email` (self/admin), POST `/api/profile/:uid` (self/admin)
- History: GET/POST `/api/history/:email | :uid`
- Parcels: GET `/api/parcels` (filter with `?areaId=..` or `?serial=..`), POST `/api/parcels`
- Boxes: GET `/api/boxes` (auth), POST `/api/boxes` (admin), DELETE `/api/boxes/:id` (admin)
- Areas: POST `/api/areas` (admin)
- Report: POST `/api/boxes/report` (admin)
- EmailJS key: POST `/api/email-key`

Notes
- `/login` is deprecated (returns 410). Use Firebase client SDK to sign in. `/logout` returns success—sign out on the client.

## Repo layout

- `server/` Express app (source in `server/src`)
- `api/` Vercel serverless entry that reuses the Express app
- `public/` Static site (home/admin/history/profile/qr)
- `sim/` Standalone simulator (`sim/public/sim.html`)

## Team

- Riley Baxter
- Xu Zhang
- Peiyuan Li
- Troy Meredith
- Marlon Gao
- Jiahe Teng

## Troubleshooting

- Invalid Firebase API key in browser: ensure all Web SDK vars are set and `/api/firebase-config` returns them.
- PRIVATE_KEY issues: use literal newlines or escape with `\n` in `.env`.
- CORS: set `CORS_ORIGINS` to your local and deployed origins.
