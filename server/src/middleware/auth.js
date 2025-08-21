const admin = require('../config/firebaseAdmin');

// Verify Firebase ID token from Authorization: Bearer <token>
async function verifyAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      return res.status(401).json({ error: 'Missing or invalid Authorization header' });
    }
    const idToken = parts[1];
    if (!idToken) return res.status(401).json({ error: 'Missing token' });

    // If admin auth is unavailable (e.g., missing credentials in dev), optionally allow a dev fallback
    if (!admin || !admin.auth || typeof admin.auth !== 'function') {
      const allowDev = process.env.ALLOW_DEV_INSECURE_AUTH === '1' || process.env.NODE_ENV === 'development';
      if (!allowDev) {
        return res.status(500).json({ error: 'Auth not available on server' });
      }
      // Attempt to decode JWT payload without verifying signature (DEV ONLY). Do not use in production.
      try {
        const parts = idToken.split('.');
        if (parts.length < 2) return res.status(401).json({ error: 'Invalid token format' });
        const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8')) || {};
        const uid = payload.user_id || payload.uid || payload.sub || 'dev-uid';
        const email = payload.email || null;
        const role = process.env.DEV_DEFAULT_ROLE || 'user';
        req.user = { uid, email, claims: payload, role };
        return next();
      } catch (e) {
        return res.status(401).json({ error: 'Invalid token (dev-fallback decode failed)' });
      }
    }

    const decoded = await admin.auth().verifyIdToken(idToken);
    req.user = { uid: decoded.uid, email: decoded.email || null, claims: decoded };

    // Fetch role from users collection when available
    try {
      if (admin.firestore && typeof admin.firestore === 'function') {
        const db = admin.firestore();
        const userDoc = await db.collection('users').doc(decoded.uid).get();
        if (userDoc.exists) {
          const data = userDoc.data() || {};
          req.user.role = data.role || 'user';
        } else {
          req.user.role = 'user';
        }
      }
    } catch (e) {
      // Default to user if role lookup fails
      req.user = { ...req.user, role: req.user?.role || 'user' };
    }

    return next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireRole(role) {
  return (req, res, next) => {
    const current = (req.user && req.user.role) || 'user';
    if (current === role || current === 'admin') return next();
    return res.status(403).json({ error: 'Forbidden' });
  };
}

function requireSelfOrAdmin(getTarget) {
  return (req, res, next) => {
    const isAdmin = req.user && (req.user.role === 'admin');
    if (isAdmin) return next();
    const target = getTarget(req);
    const uid = req.user && req.user.uid;
    const email = req.user && req.user.email;
    // Allow UID match or email match (case-insensitive)
    if (target) {
      if (target === uid) return next();
      if (typeof target === 'string' && typeof email === 'string') {
        if (target.toLowerCase() === email.toLowerCase()) return next();
      }
    }
    return res.status(403).json({ error: 'Forbidden' });
  };
}

module.exports = { verifyAuth, requireRole, requireSelfOrAdmin };
