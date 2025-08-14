# Web Backend (Next.js API Routes)

- Serverless API on Vercel with Firebase Admin.
- Validate env using `src/lib/env.ts`.
- CORS controlled via `CORS_ORIGIN`.

Routes:
- GET/POST /api/profile
- GET/POST /api/history
- POST /api/parcels
- POST /api/email-key
- GET /api/health

Run locally:
- dev: next dev -p 4000
- build: next build
- start: next start -p 4000

Env: copy `.env.example` to `.env.local` and fill Firebase creds.
