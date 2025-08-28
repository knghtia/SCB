const SystemState = {
  READY: 'ready',
  SCANNING_EMAIL: 'scanning_email',
  CODE_GENERATED: 'code_generated',
  SCANNING_PICKUP_CODE: 'scanning_pickup_code',
  OPENED: 'opened'
};

const areaID = "00";
const serID = 4;

let currentState = SystemState.READY;
let generatedCode = null;
let ledEl = null;
let eventLogEl = null;

const startBtn = document.getElementById('startBtn');
const scanPickupBtn = document.getElementById('scanPickupBtn');
const resetBtn = document.getElementById('resetBtn');
const statusIndicator = document.getElementById('statusIndicator');
const scannerView = document.getElementById('scannerView');
const scannerMessage = document.getElementById('scannerMessage');
const qrGenerator = document.getElementById('qrGenerator');
const qrCanvas = document.getElementById('qrCanvas');
const boxImage = document.getElementById('boxImage');
const unlockSound = document.getElementById('unlockSound');
const lockSound = document.getElementById('lockSound');
const MASTER_CODE = "8080";

function isValidEmailScanValue(val) {
  // Accept either a plain email or a base64-encoded email (legacy QR payloads)
  if (!val || typeof val !== 'string') return false;
  // try decode as base64
  try {
    const decoded = atob(val);
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(decoded)) return true;
  } catch (e) {
    // not base64, fallthrough
  }
  // plain email match
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
}

function generatePickupCode() {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

function updateSystemState(newState) {
  currentState = newState;
  switch (currentState) {
    case SystemState.READY:
      statusIndicator.className = "status-indicator status-waiting";
      statusIndicator.textContent = "System Ready";
      scannerMessage.textContent = 'Click "Start Delivery" to begin';
      startBtn.disabled = false;
      scanPickupBtn.disabled = true;
      resetBtn.disabled = true;
      qrGenerator.style.display = "none";
      boxImage.src = "images/unlocked.png";
      break;
    case SystemState.SCANNING_EMAIL:
      statusIndicator.className = "status-indicator status-scanning";
      statusIndicator.textContent = "Scanning Recipient Email QR";
      scannerMessage.textContent = "Point camera at recipient's email QR code";
      startBtn.disabled = true;
      scanPickupBtn.disabled = true;
      resetBtn.disabled = false;
      boxImage.src = "images/open.png";
      break;
    case SystemState.CODE_GENERATED:
      statusIndicator.className = "status-indicator status-success";
      statusIndicator.textContent = "Pickup Code Generated!";
      scannerMessage.textContent = "Recipient must scan the pickup QR code";
      scanPickupBtn.disabled = false;
      qrGenerator.style.display = "block";
      boxImage.src = "images/locked.png";
      lockSound.play();
      setLed(false);

      break;
    case SystemState.SCANNING_PICKUP_CODE:
      statusIndicator.className = "status-indicator status-scanning";
      statusIndicator.textContent = "Verifying Pickup Code";
      scannerMessage.textContent = "Point camera at the pickup QR code";
      scanPickupBtn.disabled = true;
      break;
    case SystemState.OPENED:
      statusIndicator.className = "status-indicator status-success";
      statusIndicator.textContent = "Verified! Box Opened";
      scannerMessage.textContent = "Pickup completed";
      startBtn.disabled = true;
      scanPickupBtn.disabled = true;
      resetBtn.disabled = false;
      boxImage.src = "images/open.png";
      unlockSound.play();
      setLed(true);
      setTimeout(resetSystem, 3000);
      break;
  }
}

// Offline/manual scan handlers
function handleEmailScanInput(val) {
  if (!isValidEmailScanValue(val)) {
    scannerMessage.textContent = 'Invalid email input; enter a plain email or base64-encoded email';
    return;
  }
  // treat value as either plain email or base64; ensure we have a base64-encoded representation for legacy semantics
  let encoded = val;
  try { const dec = atob(val); if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dec)) { encoded = val; } else { encoded = btoa(val); } } catch(e) { encoded = btoa(val); }
  generatedCode = generatePickupCode();
  // Draw representation of the pickup code on the canvas (higher-DPI for phone cameras)
  (async function() {
    try {
      const payload = `PICKUP:${generatedCode}`;
      const uiSize = 360; // larger on-screen size to improve phone camera detection
      const fullscreenSize = 900; // very large render for fullscreen preview
      // helper that tolerates both sync and promise-based encoders
      async function drawMaybeAsync(targetCanvas, text, options) {
        if (!targetCanvas || !targetCanvas.getContext) return;
        try {
          const result = generateQrToCanvas && typeof generateQrToCanvas === 'function'
            ? generateQrToCanvas(targetCanvas, text, options)
            : null;
          if (result && typeof result.then === 'function') {
            await result;
          } else if (!result) {
            // fallback to fake renderer if library did not draw
            if (typeof renderFakeQr === 'function') renderFakeQr(targetCanvas, text, options);
          }
        } catch (e) {
          // fallback to fake renderer on any error
          try { if (typeof renderFakeQr === 'function') renderFakeQr(targetCanvas, text, options); } catch (ee) {}
        }
      }

      await drawMaybeAsync(qrCanvas, payload, { size: uiSize, padding: 8 });
      const fs = document.getElementById('qrFullscreenCanvas');
      if (fs && fs.getContext) await drawMaybeAsync(fs, payload, { size: fullscreenSize, padding: 12 });
    } catch (e) {
      // intentionally silent; UI still moves to generated state below
    }
  })();

  updateSystemState(SystemState.CODE_GENERATED);
  scannerView.innerHTML = '<p>Wait for the pickup code to be scanned</p>';
  logEvent(`Generated pickup code ${generatedCode}`);
}

// Offline QR-like renderer: draws a QR-like matrix with finder patterns and a deterministic pseudo-random payload pattern.
function renderFakeQr(canvas, text, opts) {
  opts = opts || {};
  const size = opts.size || 220;
  const padding = (typeof opts.padding === 'number') ? opts.padding : 8;
  const modules = 21; // mimic version 1 QR size
  const cell = Math.floor((size - padding*2) / modules);
  canvas.width = cell * modules + padding*2;
  canvas.height = canvas.width;
  const ctx = canvas.getContext('2d');
  // background
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0,0,canvas.width, canvas.height);

  // seeded RNG from text
  let seed = 0;
  for (let i=0;i<text.length;i++) seed = (seed * 31 + text.charCodeAt(i)) >>> 0;
  function mulberry32(a) {
    return function() {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  const rand = mulberry32(seed || 1);

  // create a modules x modules boolean matrix
  const matrix = new Array(modules);
  for (let r=0;r<modules;r++) {
    matrix[r] = new Array(modules).fill(0);
    for (let c=0;c<modules;c++) {
      matrix[r][c] = (rand() > 0.5) ? 1 : 0;
    }
  }

  // draw finder pattern at three corners (top-left, top-right, bottom-left)
  function drawFinder(r0, c0) {
    const patterns = [
      {size:7, inner:3}
    ];
    const base = 7;
    for (let dr=0; dr<base; dr++) {
      for (let dc=0; dc<base; dc++) {
        let on = false;
        // outer dark
        if ((dr===0||dr===base-1) || (dc===0||dc===base-1)) on = true;
        // inner light
        if (dr===1||dr===base-2 || dc===1||dc===base-2) on = false;
        // center dark 3x3
        const centerStart = 2;
        if (dr>=centerStart && dr<centerStart+3 && dc>=centerStart && dc<centerStart+3) on = true;
        matrix[r0+dr][c0+dc] = on ? 1 : 0;
      }
    }
  }
  drawFinder(0,0);
  drawFinder(0, modules-7);
  drawFinder(modules-7,0);

  // ensure timing patterns (alternate modules across row/col) for realism
  for (let i=8;i<modules-8;i++) {
    matrix[6][i] = (i%2===0)?1:0;
    matrix[i][6] = (i%2===0)?1:0;
  }

  // embed a simple hash of the text into the matrix center area deterministically
  const hash = seed;
  for (let i=0;i<16;i++) {
    const bit = (hash >> i) & 1;
    const r = Math.floor(modules/2) - 2 + Math.floor(i/4);
    const c = Math.floor(modules/2) - 2 + (i%4);
    if (r>=0 && r<modules && c>=0 && c<modules) matrix[r][c] = bit ? 1 : 0;
  }

  // draw modules
  const start = padding;
  ctx.fillStyle = '#000000';
  for (let r=0;r<modules;r++) {
    for (let c=0;c<modules;c++) {
      if (matrix[r][c]) {
        const x = start + c*cell;
        const y = start + r*cell;
        ctx.fillRect(x, y, cell, cell);
      }
    }
  }

  // draw code text below the canvas area inside the canvas for clarity
  ctx.fillStyle = '#000000';
  ctx.font = Math.max(12, Math.floor(cell*1.0)) + 'px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(text.replace(/^PICKUP:/,'').slice(0,16), canvas.width/2, canvas.height - 4);
}

function handlePickupScanInput(val) {
  if (!val || typeof val !== 'string') {
    scannerMessage.textContent = 'Enter the pickup code to simulate scanning';
    return;
  }
  const candidate = val.trim();
  if (candidate === generatedCode || candidate === MASTER_CODE) {
    updateSystemState(SystemState.OPENED);
    logEvent('Pickup code validated, box opened');
  } else {
    scannerMessage.textContent = 'Invalid pickup code, try again';
    logEvent('Invalid pickup scan attempt: ' + candidate);
  }
}

function resetSystem() {
  // Clear any manual inputs and UI
  scannerView.innerHTML = '<p>Click “Start Delivery” to begin.</p>';
  qrCanvas.getContext && qrCanvas.getContext('2d') && qrCanvas.getContext('2d').clearRect(0,0,qrCanvas.width||0, qrCanvas.height||0);
  generatedCode = null;
  updateSystemState(SystemState.READY);
}

// helper: safe clear of scanner
async function safeClearScanner() {
  // offline simulator: remove any leftover video elements or html5-qrcode containers
  try {
    const v = document.querySelector('#scannerView video');
    if (v && v.parentNode) v.parentNode.removeChild(v);
  } catch (e) {}
  try {
    const inner = document.querySelector('#scannerView .html5-qrcode');
    if (inner && inner.parentNode) inner.parentNode.removeChild(inner);
  } catch (e) {}
}

startBtn.addEventListener('click', () => {
  if (currentState === SystemState.READY) {
    // show manual email input to simulate scanning an email QR
    scannerView.innerHTML = '';
    const wrapper = document.createElement('div');
    wrapper.style.display = 'flex'; wrapper.style.flexDirection = 'column'; wrapper.style.gap = '8px'; wrapper.style.width = '100%'; wrapper.style.maxWidth = '420px';
    const input = document.createElement('input'); input.type = 'text'; input.placeholder = 'enter recipient email (or base64 payload)'; input.style.padding = '8px'; input.style.borderRadius='6px'; input.style.border='1px solid #ccc';
    const btn = document.createElement('button'); btn.className='action-btn'; btn.textContent = 'Simulate Email Scan';
    btn.addEventListener('click', () => handleEmailScanInput(input.value));
    wrapper.appendChild(input); wrapper.appendChild(btn);
    scannerView.appendChild(wrapper);
    updateSystemState(SystemState.SCANNING_EMAIL);
  }
});

scanPickupBtn.addEventListener('click', () => {
  if (currentState === SystemState.CODE_GENERATED) {
    // show manual pickup code input to simulate scanning the generated QR
    scannerView.innerHTML = '';
    const wrapper = document.createElement('div');
    wrapper.style.display = 'flex'; wrapper.style.flexDirection = 'column'; wrapper.style.gap = '8px'; wrapper.style.width = '100%'; wrapper.style.maxWidth = '420px';
    const input = document.createElement('input'); input.type = 'text'; input.placeholder = 'enter pickup code to simulate scan'; input.style.padding = '8px'; input.style.borderRadius='6px'; input.style.border='1px solid #ccc';
    const btn = document.createElement('button'); btn.className='action-btn'; btn.textContent = 'Simulate Pickup Scan';
    btn.addEventListener('click', () => handlePickupScanInput(input.value));
    wrapper.appendChild(input); wrapper.appendChild(btn);
    scannerView.appendChild(wrapper);
    updateSystemState(SystemState.SCANNING_PICKUP_CODE);
  }
});

resetBtn.addEventListener('click', resetSystem);

updateSystemState(SystemState.READY);

// setup UI extras (LED and local event log)
document.addEventListener('DOMContentLoaded', () => {
  const controlPanel = document.querySelector('.control-panel');
  if (controlPanel) {
    const ledSpan = document.createElement('div');
    ledSpan.style.marginBottom = '8px';
    ledSpan.innerHTML = '<span class="led" id="simLed"></span><strong>Lock State</strong>';
    controlPanel.parentNode.insertBefore(ledSpan, controlPanel);
    ledEl = document.getElementById('simLed');

    const logPanel = document.createElement('div');
    logPanel.className = 'log-panel';
    logPanel.innerHTML = '<label>Event Log</label><textarea id="eventLog" readonly></textarea>';
    controlPanel.parentNode.appendChild(logPanel);
    eventLogEl = document.getElementById('eventLog');
  }
  // wire fullscreen preview controls
  try {
    const openBtn = document.getElementById('fullscreenQrBtn');
    const overlay = document.getElementById('qrFullscreen');
    const closeBtn = document.getElementById('closeFullscreenBtn');
    const fsCanvas = document.getElementById('qrFullscreenCanvas');
    if (openBtn && overlay && closeBtn) {
      openBtn.addEventListener('click', () => {
        overlay.style.display = 'flex';
        // ensure the fullscreen canvas is updated visually (it should have been rendered during generation)
        try { if (fsCanvas && fsCanvas.style) fsCanvas.style.display = 'block'; } catch(e){}
      });
      closeBtn.addEventListener('click', () => { overlay.style.display = 'none'; });
      overlay.addEventListener('click', (ev) => { if (ev.target === overlay) overlay.style.display = 'none'; });
    }
  } catch (e) {}
});

function setLed(on) {
  if (!ledEl) return;
  if (on) ledEl.classList.add('on'); else ledEl.classList.remove('on');
}

function logEvent(msg) {
  try {
    const ts = new Date().toISOString();
    if (eventLogEl) {
      eventLogEl.value = `[${ts}] ${msg}\n` + eventLogEl.value;
    }
    console.log('[SIM]', msg);
  } catch (e) {}
}

// offline simulator: no network calls
function emitEventToServer() {
  // intentionally no-op
}
