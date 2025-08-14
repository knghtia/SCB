# Web Frontend (Next.js)

- Dev: Next.js app router with Firebase Auth.
- Env: copy `.env.example` to `.env.local` and fill Firebase + API base.

Run:

- dev: next dev -p 3000
- build: next build
- start: next start -p 3000

Key pages:
- /auth: email/password login & register.
- /profile: get/save profile (requires login).
- /history: parcel history (requires login).
- /qr: render QR from ?c= param.
- /p: consume query and create parcel entry.
