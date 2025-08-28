Smart Courier Box — Simulator (offline)

This folder contains a small, fully-offline simulator for the Smart Courier Box. It intentionally uses no network resources so you can use it without internet access.

Quick overview
- Entry page: `sim/public/sim.html`
- Simulator runtime: `sim/public/sim.js`
- Local QR encoder wrapper: `sim/public/lib/qrcode-generator.js`
- Fallback QR-like renderer (client-side) is `renderFakeQr(...)` in `sim/public/sim.js`

Key behaviors (offline)
- "Start Delivery" shows a manual input to simulate scanning a recipient email QR (accepts a plain email or a base64-encoded payload).
- When you simulate an email scan the simulator generates a 4-digit pickup code and draws a QR-like image on the canvas.
- "Scan Pickup Code" shows a manual input to simulate scanning a pickup QR — enter the 4-digit code (or the master code) to open the box.
- Master override code: `8080`
- The simulator keeps all event logging local to the browser (an event log textarea). No network calls are made by the simulator by default.

How to run locally (quick)
1) Serve the repo or open the file directly. To serve with Python 3 from the repository root:

```bash
python3 -m http.server 8000
# then open http://localhost:8000/sim/public/sim.html
```

2) Interact with the UI:
- Start Delivery → enter an email → Simulate Email Scan → QR will be drawn and a pickup code generated.
- Scan Pickup Code → enter the pickup code (or `8080`) → Simulate Pickup Scan → box will open.

Where to swap-in a standards QR encoder
The project already contains a local wrapper at `sim/public/lib/qrcode-generator.js` that exposes a single function:

- `generateQrToCanvas(canvas, text, opts)`

Current behavior: the wrapper falls back to `renderFakeQr(...)` (a deterministic, offline QR-like renderer in `sim.js`).

To replace with a standards-compliant encoder (fully offline):
1. Add the encoder source file into `sim/public/lib/` (choose an MIT/permits license). A small, popular option is a bundled minified encoder that exposes a function to render to a canvas.
2. Implement `global.QRCodeGenerator.renderToCanvas(canvas, text, opts)` in that bundled file (or modify `qrcode-generator.js` to call the encoder). The wrapper will prefer that function.
3. No other simulator changes are required — `sim.js` calls `generateQrToCanvas(...)` and will use the bundled encoder automatically.

Notes & tips
- The simulator intentionally does not call the server. There is a development route on the server (`/api/sim/events`) that accepts POSTs, but the simulator's `emitEventToServer` is currently a no-op to maintain offline behavior.
- The simple QR-like renderer is deterministic based on the payload; it should be visually scannable by human testers. If you need machine-scannable, add a real encoder into `sim/public/lib/` as described above.
- If you want optional network emission for local development, I can add a simple toggle in the UI that will re-enable posting to `/api/sim/events` (gated and opt-in).

If you'd like, I can now vendor a small MIT-licensed QR encoder into `sim/public/lib/` and wire it up (fully offline and standards-compliant). Say "yes, add encoder" and I'll add it next.
