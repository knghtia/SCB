const app = require('../src/index');

// Export a minimal Vercel-compatible handler that forwards the Node request/response
// to the Express `app` instance. This avoids the serverless-http dependency and
// prevents long-running builder child processes during `vercel dev`.
module.exports = (req, res) => {
	// If Vercel routes to this function under /api/*, strip the leading /api
	// so the Express app's routes (e.g. /health) still match.
	if (req.url && req.url.startsWith('/api')) {
		req.url = req.url.replace(/^\/api/, '') || '/';
		// also adjust originalUrl if present
		if (req.originalUrl && req.originalUrl.startsWith('/api')) {
			req.originalUrl = req.originalUrl.replace(/^\/api/, '') || '/';
		}
	}

	// Express apps are callable: app(req, res)
	return app(req, res);
};
