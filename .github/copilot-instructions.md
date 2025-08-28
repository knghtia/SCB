# Copilot instructions — Smart-Courier-Box (repository)

Purpose
- Fast orientation for AI coding agents working across this repo (server, public UI, simulator).

Quick checklist for common tasks
- Run server tests: `npm --prefix server test` (Jest). See `server/` for test code.
- Run simulator smoke test: `node sim/tools/sim-smoke.test.js` (starts tiny static server + Playwright).
- Serve static UI for manual QA: `python3 -m http.server 8000` from repo root and open `/sim/public/sim.html` or `public/*.html`.

Big-picture architecture
- server/: Express app + Firebase Admin integration (`server/src/index.js`). Exposes `/api/*` and serves `public/` statics. Server exports `app` for serverless (Vercel) use.
- public/: Static frontend pages (vanilla JS + Bootstrap helpers). A shared frame script `public/frame.js` centralizes nav/modal behavior and `#mainContent` convention.
- sim/: Offline simulator (single-page) meant for device testing; primary files: `sim/public/sim.html`, `sim/public/sim.js`, and `sim/public/lib/qrcode-generator.js` (wrapper).

Project-specific conventions & hotspots
- Offline-first simulator: `emitEventToServer()` is intentionally a no-op; do not add network calls unless explicitly gated.
- QR encoder integration point: the wrapper `generateQrToCanvas(canvas, text, opts)` in `sim/public/lib/qrcode-generator.js` — vendor encoder sources under `sim/public/lib/` and load them before the wrapper in `sim/public/sim.html`.
- Shared frame & modal patterns: `public/frame.js` moves page content into `#mainContent`, centralizes modals into `#scb-shared-modals`, and exposes `SCB_openModal`/`SCB_closeModal`. Prefer these helpers when editing pages.
- Auth pattern: client reads runtime Firebase config from `/api/config`; server uses Firebase Admin SDK from `server/config/firebaseAdmin.js`. Server profile endpoints verify idTokens in non-test envs.
- Master override: simulator master pickup code `8080` is used for manual testing; keep tests in sync if you change it.

Testing & CI notes
- Playwright usage: `sim/tools/sim-smoke.test.js` demonstrates a headless smoke test. Install browsers when modifying Playwright with `npx playwright install` or vendor browser binaries for CI.
- Integration tests: `server/src/__tests__/firebase.integration.test.js` require real Firebase env vars and are skipped unless credentials are present. Use `.env` (do not commit) or CI secrets.

Developer workflows & commands
- Start server in dev: `npm --prefix server run dev` (see `server/package.json`).
- Run all server tests: `npm --prefix server test`.
- Local serverless emulation: `npx vercel dev` (respects `server/api/index.js` mapping).

Implementation guidance for AI
- Preserve offline guarantees in `sim/` by default. If adding network behavior, add a clear opt-in flag and document it.
- When changing QR rendering, prefer setting CSS display size and passing DPR-scaled `opts.width` to the encoder so phone cameras can read the output (see `sim/public/lib/qrcode-generator.js` DPR handling).
- Keep public page structure stable: pages should expose a `#mainContent` element or allow `frame.js` to create one; avoid adding floating modals outside the shared container unless necessary.

Where to look first
- `server/src/index.js` — API, static serving, Firestore usage patterns.
- `public/frame.js` — UI framing, modal, and auth UX helpers.
- `sim/public/sim.js` and `sim/public/lib/qrcode-generator.js` — simulator logic and QR wrapper.
- `sim/tools/sim-smoke.test.js` — example automated UI smoke test.

When in doubt
- Ask the repo owner (Riley Baxter) for approval before introducing network dependencies, changing master test codes, or adding browser-heavy CI steps.

If you want this merged into repo root as a shorter summary or expanded with CI examples (GitHub Actions job for Playwright), request which form and I'll add it.
