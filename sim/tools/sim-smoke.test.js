/* Minimal smoke test for the SCB simulator
   - Serves files from sim/public on port 8000
   - Uses Playwright to interact headless
   Run: node sim/tools/sim-smoke.test.js
*/
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const PORT = process.env.SIM_PORT ? Number(process.env.SIM_PORT) : 8000;

function serveStatic(req, res) {
  try {
    let urlPath = decodeURIComponent(new URL(req.url, `http://localhost`).pathname);
    if (urlPath === '/' || urlPath === '') urlPath = '/sim.html';
    const filePath = path.join(PUBLIC_DIR, urlPath.replace(/^\//, ''));
    if (!filePath.startsWith(PUBLIC_DIR)) return (res.statusCode = 403, res.end('Forbidden'));
    fs.stat(filePath, (err, st) => {
      if (err) return res.writeHead(404), res.end('Not found');
      const stream = fs.createReadStream(filePath);
      res.writeHead(200, { 'Content-Type': getContentType(filePath) });
      stream.pipe(res);
    });
  } catch (e) {
    res.writeHead(500); res.end('Internal');
  }
}

function getContentType(fp) {
  const ext = path.extname(fp).toLowerCase();
  switch (ext) {
    case '.html': return 'text/html';
    case '.js': return 'application/javascript';
    case '.css': return 'text/css';
    case '.png': return 'image/png';
    case '.jpg': case '.jpeg': return 'image/jpeg';
    case '.mp3': return 'audio/mpeg';
    case '.json': return 'application/json';
    case '.svg': return 'image/svg+xml';
    default: return 'application/octet-stream';
  }
}

(async () => {
  const server = http.createServer(serveStatic);
  await new Promise((resolve, reject) => server.listen(PORT, err => err ? reject(err) : resolve()));
  console.log(`Static server started on http://localhost:${PORT}`);

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  try {
    await page.goto(`http://localhost:${PORT}/sim.html`, { waitUntil: 'networkidle' });

    // Start delivery
    await page.click('#startBtn');
    // Wait for manual input to appear
    await page.waitForSelector('#scannerView input', { timeout: 5000 });
    await page.fill('#scannerView input', 'test@example.com');
    // Click simulate email scan inside scannerView
    await page.click('#scannerView button');

    // Wait for QR generator visible or event log updated
    await page.waitForSelector('#qrGenerator', { state: 'visible', timeout: 5000 });

    // Read event log (if present) to extract generated code
    let logText = '';
    try {
      await page.waitForSelector('#eventLog', { timeout: 2000 });
      logText = await page.$eval('#eventLog', el => el.value || '');
    } catch (e) {
      // fallback: try reading visible text
      logText = await page.evaluate(() => document.body.innerText || '');
    }

    const m = logText.match(/Generated pickup code (\d{3,6})/);
    const pickupCode = m ? m[1] : null;
    console.log('Discovered pickup code:', pickupCode || '(none)');

    // Simulate pickup scan
    await page.click('#scanPickupBtn');
    await page.waitForSelector('#scannerView input', { timeout: 5000 });
    const codeToUse = pickupCode || '8080';
    await page.fill('#scannerView input', codeToUse);
    await page.click('#scannerView button');

    // Wait for OPENED state (statusIndicator text)
    await page.waitForFunction(() => {
      const el = document.getElementById('statusIndicator');
      return el && /Opened|Verified/.test(el.textContent || '');
    }, { timeout: 5000 });

    console.log('Smoke test: PASS - box opened/verified');
    await browser.close();
    server.close();
    process.exit(0);
  } catch (err) {
    console.error('Smoke test: FAIL', err && err.message ? err.message : err);
    try { await browser.close(); } catch(e){}
    server.close();
    process.exit(2);
  }
})();
