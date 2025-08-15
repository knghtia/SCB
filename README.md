# Smart Courier Box (SCB)

The **Smart Courier Box (SCB)** is a secure, semi-automated delivery system designed to prevent parcel theft and misplacement. It enables safe and convenient package deliveries that users can access at their convenience via a web interface.

## Features

- 📦 Secure and contactless parcel delivery
- 🔒 User authentication and parcel access control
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

- `server/` - Express server and API (exports `app` and includes a serverless wrapper at `server/api/index.js`).
- `public/` - Static frontend files (moved from `client/public`).
- `sim/` - Simulator app and assets (`sim/public`).

Quick start (development)

1) Place your `.env` file in the project root (do NOT commit it). Required values: `PROJECT_ID`, `client_email` (or `CLIENT_EMAIL`) and `private_key` (or `PRIVATEKEY`).

2) Install server dependencies and start the development server (PowerShell):

```powershell
npm --prefix server install
npm --prefix server run dev
```

The server serves static content from the repo-root `public/` directory and exposes API endpoints under `/api` and a health endpoint at `/health`.

Production deployment (Vercel)

This repo is configured to deploy on Vercel with serverless functions and static hosting. Important notes:

- Vercel uses `server/api/index.js` as the serverless handler (the Express `app` is exported from `server/src/index.js`).
- Set these Environment Variables in the Vercel project settings (do not commit them):
	- `PROJECT_ID`
	- `CLIENT_EMAIL` (or `client_email`)
	- `PRIVATE_KEY` (ensure this value contains actual newlines, not `\\n` sequences)
	- Optional: `API_KEY`, `AUTH_DOMAIN`, `PUBLICKEY`, `DEBUG_ENV`

To deploy:

1. Push your branch to the repo connected to your Vercel project.
2. Add the required environment variables via Vercel dashboard (Project Settings -> Environment Variables). For `PRIVATE_KEY`, paste the multi-line key exactly as provided by Google Cloud service account JSON.
3. Vercel will build and route `/api/*` to the serverless function and serve static files from `public/`.

Local emulation

Use the Vercel CLI to emulate functions locally:

```powershell
npx vercel dev
```

Run server tests:

```powershell
npm --prefix server test
```

Security

- Never commit `.env` or private keys. Use Vercel/environment provider secrets for production.

If you want, I can add a small `DEPLOY.md` with exact screenshots/steps for Vercel or wire up GitHub Actions to run `npm --prefix server test` on push.

