# Copilot instructions — `sim/` (Simulator)

Purpose
- This file orients AI coding agents to the `sim/` subproject: a fully-offline web simulator used to mimic Smart Courier Box interactions without network access.

Quick checklist for changes
- Run/validate: `node tools/sim-smoke.test.js` (starts a tiny static server and runs a headless Playwright smoke test).
- Serve locally for manual QA: `python3 -m http.server 8000` from repo root and open `/sim/public/sim.html` or run from `sim/` folder.
- Key files to inspect/edit: `sim/public/sim.html`, `sim/public/sim.js`, `sim/public/lib/qrcode-generator.js`, `sim/tools/sim-smoke.test.js`.

Big picture
- The simulator is a single-page, offline UI that simulates two-step delivery: (1) courier registers/delivers (simulate email QR) → generates a pickup code & QR on a canvas, (2) recipient scans pickup QR (manual input) → box opens.
- All sim logic lives in `sim/public/sim.js`. UI markup lives in `sim/public/sim.html`.
- QR generation is pluggable via `generateQrToCanvas(canvas, text, opts)` exposed by `sim/public/lib/qrcode-generator.js`. The wrapper prefers a local vendor encoder (if present) and falls back to `renderFakeQr()` in `sim.js`.

Project-specific conventions
- Offline-first: the sim intentionally makes no network calls; `emitEventToServer()` is a no-op. Do not introduce external network dependencies by default.
- Wrapper entrypoint: change or vendor encoders into `sim/public/lib/` and ensure the wrapper exposes a `toCanvas`-compatible API or `QRCodeGenerator.renderToCanvas`.
- Simple DOM conventions: UI uses `#qrCanvas`, `#qrGenerator`, `#scannerView`, and `#eventLog` IDs — tests and scripts read these elements directly.
- Master code: `8080` acts as an override in `sim.js` for testing; keep this unless updating test harness.

Testing & automation
- Headless smoke test: `node sim/tools/sim-smoke.test.js` — this starts an HTTP server on port 8000 and runs a Playwright script that exercises the UI end-to-end. Add Playwright browsers with `npx playwright install` when adding or updating Playwright.
- Manual quick check: serve `sim/public` and manually click Start Delivery → Simulate Email Scan → then Scan Pickup Code.

Hotspots & examples (where to look first)
- `sim/public/lib/qrcode-generator.js` — wrapper; modify to call a local `qrcode.min.js` or adapt options (size, width, margin) for better camera detection.
- `sim/public/sim.js` — primary logic: `handleEmailScanInput()`, `renderFakeQr()`, `handlePickupScanInput()`, UI state machine `SystemState`.
  - To increase scan reliability for phones, change the default `size` passed to `generateQrToCanvas(...)` here (we use 360 in the current branch).
- `sim/public/sim.html` — contains the preview button and overlay (`#fullscreenQrBtn`, `#qrFullscreenCanvas`) useful for manual phone scanning.
- `sim/tools/sim-smoke.test.js` — Playwright based smoke test; use it as a model for automated checks.

Integration points
- No production network integration by default. For optional local dev mode you can toggle `emitEventToServer()` to POST to `/api/sim/events` on the main server; avoid enabling this in CI unless intended.
- If vendoring a QR encoder, ensure it is loaded before the wrapper in `sim/public/sim.html`.

Guidelines for code changes
- Preserve the offline guarantee by default. If a change requires network access (e.g., fetching encoder), vendor the resource under `sim/public/lib/` and reference it locally.
- Keep the wrapper signature `generateQrToCanvas(canvas, text, opts)` stable: tests and `sim.js` call it directly.
- When changing canvas rendering: set CSS size and supply a DPR-scaled `opts.width` to the encoder for high-DPI clarity (improves phone camera scanning).

When to ask maintainers
- If you need to introduce a network dependency or change the master override code, check with the repo owner (Riley Baxter) first.
- If adding CI automation that depends on Playwright browsers, confirm test envs permit browser downloads or vendor the browser artifacts.

If anything in these instructions is unclear or you want narrower focus (for example: only encoder work, only automation, or accessibility improvements), say which area and I'll refine the instructions.
