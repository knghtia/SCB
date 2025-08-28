/*
 * qrcode-generator wrapper (offline placeholder)
 * Exposes generateQrToCanvas(canvas, text, opts)
 *
 * Note: This file is a local wrapper. To replace with a standards-compliant
 * QR encoder, replace the implementation below with a bundled encoder (MIT)
 * and keep the same function signature.
 */
(function(global){
  function generateQrToCanvas(canvas, text, opts) {
    opts = opts || {};
    // Prefer a real encoder if vendorized locally as `QRCode` (common API `toCanvas`).
    if (global.QRCode && typeof global.QRCode.toCanvas === 'function') {
      try {
        // The upstream library supports both callback and promise styles.
        const rv = global.QRCode.toCanvas(canvas, text, opts);
        return rv;
      } catch (e) {
        // fallthrough to other options
      }
    }
    // Legacy local adapter name (previous plan) - support both for compatibility.
    if (global.QRCodeGenerator && typeof global.QRCodeGenerator.renderToCanvas === 'function') {
      return global.QRCodeGenerator.renderToCanvas(canvas, text, opts);
    }
    // Fallback: call existing renderer if present (renderFakeQr). This keeps the sim offline.
    if (typeof global.renderFakeQr === 'function') {
      return global.renderFakeQr(canvas, text, opts);
    }
    // Last resort: draw plain text
    try {
      const ctx = canvas.getContext && canvas.getContext('2d');
      if (!ctx) return;
      const size = opts.size || 220;
      canvas.width = size; canvas.height = size;
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0,0,canvas.width, canvas.height);
      ctx.fillStyle = '#000'; ctx.font = '20px monospace'; ctx.textAlign = 'center'; ctx.textBaseline='middle';
      ctx.fillText(String(text).slice(0,32), canvas.width/2, canvas.height/2);
    } catch (e) { /* silent */ }
  }

  global.generateQrToCanvas = generateQrToCanvas;
})(this);
