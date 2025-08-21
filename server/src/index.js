require('dotenv').config();
const express = require('express');
const app = express();
const path = require('path');
const Client = require('@emailjs/nodejs');
const { createCanvas, loadImage } = require('canvas');
const QRCode = require('qrcode');

// --- Firebase Admin SDK (centralized) ---
const admin = require('./config/firebaseAdmin');
const { verifyAuth, requireRole, requireSelfOrAdmin } = require('./middleware/auth');
const db = admin.firestore();
// Safe server timestamp helper (works even when admin FieldValue is unavailable in dev)
const serverTimestamp = () => (
    admin && admin.firestore && admin.firestore.FieldValue && typeof admin.firestore.FieldValue.serverTimestamp === 'function'
        ? admin.firestore.FieldValue.serverTimestamp()
        : new Date().toISOString()
);

const port = process.env.PORT || 8080;

app.use(express.json());

// Minimal CORS with optional allowlist via CORS_ORIGINS (comma separated)
const allowedOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
app.use((req, res, next) => {
    const origin = req.get('origin');
    if (origin && (allowedOrigins.length === 0 || allowedOrigins.includes(origin))) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');
        res.setHeader('Access-Control-Allow-Headers', 'X-Requested-With,Content-Type,Authorization');
        if (allowedOrigins.includes(origin)) {
            res.setHeader('Access-Control-Allow-Credentials', 'true');
        }
    }
    if (req.method === 'OPTIONS') return res.sendStatus(200);
    next();
});

// Resolve public directory robustly (several possible locations depending on how server is started)
const fs = require('fs');
const candidatePublicDirs = [
    path.join(__dirname, '..', '..', 'public'), // repo-root when running from server/src (server/src -> ../.. -> repo)
    path.join(process.cwd(), '..', 'public'), // when cwd is server
    path.join(process.cwd(), 'public') // when cwd is repo root
];
let publicDir = candidatePublicDirs.find(d => fs.existsSync(d));
if (!publicDir) {
    // fallback to repo-root candidate and warn
    publicDir = path.join(__dirname, '..', '..', 'public');
    console.warn('Warning: public directory not found in candidate locations, defaulting to', publicDir);
}
// Serve register.html as the default index page instead of index.html
app.use(express.static(publicDir, { index: 'register.html' }));

app.get("/", (req, res) => {
    res.sendFile(path.join(publicDir, "register.html"));
});

app.get("/home", (req, res) => {
    res.sendFile(path.join(publicDir, "register.html"));

});

app.get("/profile", (req, res) => {
    res.sendFile(path.join(publicDir, "profile.html"));

});

// Admin page (simple static admin UI)
app.get("/admin", (req, res) => {
    res.sendFile(path.join(publicDir, "admin.html"));

});

app.get("/qr", (req, res) =>{
    res.sendFile(path.join(publicDir, "qr.html"));

})

app.get("/data", (req, res) =>{
    res.sendFile(path.join(publicDir, "data.html"));

})

app.get("/history", (req, res) =>{
    res.sendFile(path.join(publicDir, "history.html"));

})

// Health-check endpoint
app.get('/health', (req, res) => {
    res.json({ status: 'ok', uptime: process.uptime() });
});

// Expose client-safe Firebase config to initialize Firebase SDK on the web
app.get('/api/firebase-config', (req, res) => {
    res.json({
        apiKey: process.env.API_KEY,
        authDomain: process.env.AUTH_DOMAIN,
        projectId: process.env.PROJECT_ID,
        storageBucket: process.env.STORAGE_BUCKET,
        messagingSenderId: process.env.MESSAGING_SENDER_ID,
        appId: process.env.APP_ID,
        measurementId: process.env.MEASUREMENT_ID
    });
});

app.post("/api/email-key", (req, res) =>{
    res.json({key: process.env.PUBLICKEY});
});


// Get user profile by email
app.get('/api/profile/:email', verifyAuth, requireSelfOrAdmin(req => req.params.email), async (req, res) => {
    try {
    const targetEmail = String(req.params.email || '').toLowerCase();
    const usersRef = db.collection('users');
    const snap = await usersRef.where('email', '==', targetEmail).get();
        if (snap.empty) return res.json({});
        const userDoc = snap.docs[0];
        const uid = userDoc.id;
        const profile = userDoc.data();
        profile.uid = uid;
        res.json(profile);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Delete a box by document ID
app.delete('/api/boxes/:id', verifyAuth, requireRole('admin'), async (req, res) => {
    try {
        const id = req.params.id;
        if (!id) return res.status(400).json({ error: 'Missing box id' });
        const ref = db.collection('boxes').doc(id);
        const doc = await ref.get();
        if (!doc.exists) return res.status(404).json({ error: 'Box not found' });
        await ref.delete();
        return res.json({ success: true });
    } catch (e) {
        console.error('Failed to delete box:', e);
        res.status(500).json({ error: e.message });
    }
});

// Update user profile by email (find UID first)
app.post('/api/profile/:email', verifyAuth, requireSelfOrAdmin(req => req.params.email), async (req, res) => {
    try {
        const targetEmail = String(req.params.email || '').toLowerCase();
        const callerEmail = (req.user && req.user.email) ? String(req.user.email).toLowerCase() : null;
        if (!targetEmail) return res.status(400).json({ error: 'Invalid email' });
        const usersRef = db.collection('users');
        const snap = await usersRef.where('email', '==', targetEmail).get();

        let uidToWrite = null;
        if (!snap.empty) {
            uidToWrite = snap.docs[0].id;
        } else {
            const isAdmin = req.user && req.user.role === 'admin';
            const callerUid = req.user && req.user.uid;
            // Prefer writing under the caller UID for self writes (and also allow admin writing under own uid if targeting self)
            if (callerUid && callerEmail === targetEmail) {
                uidToWrite = callerUid;
            } else if (isAdmin && admin && admin.auth && typeof admin.auth === 'function') {
                try {
                    const authUser = await admin.auth().getUserByEmail(targetEmail);
                    if (authUser && authUser.uid) uidToWrite = authUser.uid;
                } catch (err) {
                    // log once for diagnostics in dev
                    console.warn('admin.getUserByEmail failed for', targetEmail, err && err.message ? err.message : err);
                }
            } else if (!isAdmin && callerUid) {
                // Fallback: for non-admin with no matching targetEmail (should be prevented by middleware), still allow under caller uid
                uidToWrite = callerUid;
            }
        }

        if (!uidToWrite) {
            const reason = {
                targetEmail,
                callerEmail,
                hasCallerUid: !!(req.user && req.user.uid),
                isAdmin: !!(req.user && req.user.role === 'admin')
            };
            console.warn('Profile upsert 404', reason);
            return res.status(404).json({ error: 'User not found for email', details: reason });
        }

        const payload = {
            ...req.body,
            email: targetEmail,
            updatedAt: serverTimestamp()
        };
        // If first time (no doc existed), also set createdAt
        if (snap.empty) payload.createdAt = serverTimestamp();

        await db.collection('users').doc(uidToWrite).set(payload, { merge: true });
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Get user history by email (find UID first, use 'parcels' collection)
app.get('/api/history/:email', verifyAuth, requireSelfOrAdmin(req => req.params.email), async (req, res) => {
    try {
        const usersRef = db.collection('users');
        const snap = await usersRef.where('email', '==', req.params.email).get();
        if (snap.empty) return res.json([]);
        const uid = snap.docs[0].id;
        const parcelsSnap = await db.collection('parcels').where('recipientId', '==', uid).get();
        const parcels = parcelsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        // Enrich parcels with area name (from areas collection) and ensure serialNumber field is present
        const areasRef = db.collection('areas');
        const data = await Promise.all(parcels.map(async (p) => {
            let areaName = null;
            try {
                if (p.areaId) {
                    const areaDoc = await areasRef.doc(String(p.areaId)).get();
                    if (areaDoc.exists) {
                        const ad = areaDoc.data();
                        if (ad && ad.area) areaName = ad.area;
                    }
                    if (!areaName) {
                        const aSnap = await areasRef.where('areaCode', '==', String(p.areaId)).limit(1).get();
                        if (!aSnap.empty) {
                            const ad = aSnap.docs[0].data();
                            if (ad && ad.area) areaName = ad.area;
                        }
                    }
                }
            } catch (e) {
                // ignore enrichment errors
            }
            return {
                ...p,
                areaName: areaName || null,
                serialNumber: p.serialNumber || p.serial || null
            };
        }));
        res.json(data);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Add history entry by email (find UID first, add to 'parcels' collection)
app.post('/api/history/:email', verifyAuth, requireSelfOrAdmin(req => req.params.email), async (req, res) => {
    try {
        const usersRef = db.collection('users');
        const snap = await usersRef.where('email', '==', req.params.email).get();
        if (snap.empty) return res.status(404).json({ error: 'User not found' });
        const uid = snap.docs[0].id;
        await db.collection('parcels').add({
            ...req.body,
            recipientId: uid,
            date: serverTimestamp()
        });
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Update user profile by uid
app.post('/api/profile/:uid', verifyAuth, requireSelfOrAdmin(req => req.params.uid), async (req, res) => {
    try {
        await db.collection('users').doc(req.params.uid).set({
            ...req.body,
            updatedAt: serverTimestamp()
        }, { merge: true });
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Get user history by uid
app.get('/api/history/:uid', verifyAuth, requireSelfOrAdmin(req => req.params.uid), async (req, res) => {
    try {
        const snap = await db.collection('users').doc(req.params.uid).collection('history').orderBy('date', 'desc').get();
        const data = snap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        res.json(data);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Add history entry by uid
app.post('/api/history/:uid', verifyAuth, requireSelfOrAdmin(req => req.params.uid), async (req, res) => {
    try {
        await db.collection('users').doc(req.params.uid).collection('history').add({
            action: req.body.action,
            date: serverTimestamp()
        });
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Add new parcel to 'parcels' collection
app.post('/api/parcels', verifyAuth, async (req, res) => {
    try {
        const { courierId, createdAt, deliveredAt, deliveryAddress, qrKeyId, recipientId, retrievedAt, status, areaId, serialNumber } = req.body;

        // Normalize serialNumber:
        // - If serialNumber looks like a short seq (numeric <=8) and areaId provided, pad to 8 and prefix areaId -> final 10-digit serial
        // - Else pad numeric serial to 10 digits
        let finalSerial = null;
        if (serialNumber !== undefined && serialNumber !== null) {
            const sRaw = String(serialNumber).replace(/\D/g, '');
            if (areaId && /^[0-9]{1,8}$/.test(sRaw)) {
                const seq8 = sRaw.padStart(8, '0');
                finalSerial = `${areaId}${seq8}`;
            } else if (/^[0-9]+$/.test(sRaw)) {
                finalSerial = sRaw.padStart(10, '0');
            } else {
                finalSerial = String(serialNumber);
            }
        }

        await db.collection('parcels').add({
            courierId,
            createdAt: createdAt === 'FIREBASE_TIMESTAMP' ? serverTimestamp() : createdAt,
            deliveredAt: deliveredAt === 'FIREBASE_TIMESTAMP' ? serverTimestamp() : deliveredAt,
            deliveryAddress,
            qrKeyId,
            recipientId,
            retrievedAt,
            status,
            areaId,
            serialNumber: finalSerial
        });
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Get boxes (defaults to type 'SCB')
app.get('/api/boxes', verifyAuth, async (req, res) => {
    try {
        const boxesRef = db.collection('boxes');
        const filterType = req.query.type || 'SCB';
        const snap = await boxesRef.where('type', '==', filterType).get();
        if (snap.empty) return res.json([]);
        let data = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        // For each box, find the most recent parcel in 'parcels' where areaId == box.areaId
        data = await Promise.all(data.map(async (b) => {
            try {
                const areaId = b.areaId || b.areaCode || null;
                if (!areaId) {
                    b.recentDeliveryCreatedAt = null;
                    return b;
                }
                // First try to find parcels matching the full box serial (areaId + box serial)
                let found = false;
                try {
                    const serialPart = (b.serialNumber || b.serial || '') + '';
                    let targetSerial = null;
                    // if serialPart looks like 8 digits and areaId provided, prefix it
                    const digits = String(serialPart).replace(/\D/g, '');
                    if (digits.length === 8 && String(areaId).length > 0) {
                        targetSerial = `${areaId}${digits}`; // 10-digit serial stored on parcels
                    } else if (digits.length === 10) {
                        targetSerial = digits;
                    }

                    if (targetSerial) {
                        // Query parcels for this area and filter by numeric serial equality (ignore leading zeros)
                        const seqDigits = digits.replace(/^0+/, '') || digits; // raw seq without leading zeros
                        try {
                            const pSnap = await db.collection('parcels').where('areaId', '==', areaId).get();
                            if (!pSnap.empty) {
                                const parcels = pSnap.docs.map(d => ({ id: d.id, ...d.data() }));
                                // Filter to those whose serialNumber digits (without leading zeros) equal seqDigits
                                const matches = parcels.filter(d => {
                                    const ps = String(d.serialNumber || d.serial || '').replace(/\D/g, '');
                                    const pnorm = ps.replace(/^0+/, '') || ps;
                                    return pnorm === seqDigits;
                                });
                                if (matches.length) {
                                    matches.sort((a, b) => {
                                        const ta = a.date || a.createdAt || null;
                                        const tb = b.date || b.createdAt || null;
                                        const va = ta && ta.seconds ? ta.seconds * 1000 : (ta ? new Date(ta).getTime() : 0);
                                        const vb = tb && tb.seconds ? tb.seconds * 1000 : (tb ? new Date(tb).getTime() : 0);
                                        return vb - va;
                                    });
                                    const p = matches[0];
                                    b.recentDeliveryCreatedAt = p.createdAt || p.date || null;
                                    found = true;
                                }
                            }
                        } catch (err) {
                            console.warn('box-specific numeric parcel lookup failed', err && err.message ? err.message : err);
                        }
                    }
                } catch (e) {
                    // non-fatal; continue to fallback
                    console.warn('Failed box-specific parcel lookup', e && e.message ? e.message : e);
                }

                if (!found) {
                    // No parcel matched the box serial -> do not fallback to area-level data
                    b.recentDeliveryCreatedAt = null;
                }
                // Also attempt to resolve box location from 'areas' collection using areaCode/areaId
                try {
                    const areasRef = db.collection('areas');
                    let areaName = null;
                    // try direct doc lookup by areaId (common pattern)
                    const areaDoc = await areasRef.doc(String(areaId)).get();
                    if (areaDoc.exists) {
                        const ad = areaDoc.data();
                        if (ad && ad.area) areaName = ad.area;
                    }
                    // fallback: query by field 'areaCode' if doc-id lookup didn't find anything
                    if (!areaName) {
                        const aSnap = await areasRef.where('areaCode', '==', String(areaId)).limit(1).get();
                        if (!aSnap.empty) {
                            const ad = aSnap.docs[0].data();
                            if (ad && ad.area) areaName = ad.area;
                        }
                    }
                    if (areaName) b.location = areaName;
                } catch (e) {
                    // non-fatal; leave location as-is
                }
            } catch (e) {
                // non-fatal: set null and continue
                b.recentDeliveryCreatedAt = null;
            }
            return b;
        }));

        res.json(data);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Create a new box for an area code. Body: { areaCode: '12' }
app.post('/api/boxes', verifyAuth, requireRole('admin'), async (req, res) => {
    try {
        const { areaCode } = req.body || {};
        if (!areaCode || !/^\d{2}$/.test(areaCode)) return res.status(400).json({ error: 'areaCode must be 2 digits' });

        // Allocate the lowest available seq for the area (fill gaps). Use a transaction
        // so concurrent creators will retry and one will win.
        const result = await db.runTransaction(async (tx) => {
            const boxesQuery = db.collection('boxes').where('areaId', '==', areaCode);
            const snap = await tx.get(boxesQuery);
            const used = new Set();
            snap.docs.forEach(d => {
                const data = d.data() || {};
                let seq = data.seq;
                if (!seq) {
                    // try parse from id like 'AA-00000004'
                    const parts = (d.id || '').split('-');
                    if (parts.length > 1) {
                        const n = parseInt(parts[1], 10);
                        if (!isNaN(n)) seq = n;
                    }
                }
                if (seq && Number.isInteger(seq) && seq > 0) used.add(Number(seq));
            });
            // find lowest missing positive integer starting from 1
            let newSeq = 1;
            while (used.has(newSeq)) newSeq++;

            const serial8 = newSeq.toString().padStart(8, '0');
            const docId = `${areaCode}-${serial8}`;
            const boxRef = db.collection('boxes').doc(docId);
            const data = {
                areaCode,
                areaId: areaCode,
                seq: newSeq,
                status: 'Normal',
                description: '',
                serialNumber: serial8,
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
                type: 'SCB'
            };
            tx.set(boxRef, data);
            return { id: docId, ...data };
        });

        res.json({ success: true, box: result });
    } catch (e) {
        console.error('Failed to create box:', e);
        res.status(500).json({ error: e.message });
    }
});

// Create or update an area document. Body: { areaId: '12', area: 'Location name' }
app.post('/api/areas', verifyAuth, requireRole('admin'), async (req, res) => {
    try {
        const { areaId, area } = req.body || {};
        if (!areaId || !/^[0-9]{2}$/.test(String(areaId))) return res.status(400).json({ error: 'areaId must be 2 digits' });
        if (!area || typeof area !== 'string' || !area.trim()) return res.status(400).json({ error: 'area (location) is required' });
        const docRef = db.collection('areas').doc(String(areaId));
        await docRef.set({ area: String(area).trim(), areaCode: String(areaId) }, { merge: true });
        return res.json({ success: true, id: docRef.id });
    } catch (e) {
        console.error('Failed to create area:', e);
        return res.status(500).json({ error: e.message });
    }
});

// Report: update status + description for all boxes matching an areaCode
app.post('/api/boxes/report', verifyAuth, requireRole('admin'), async (req, res) => {
    try {
        const { areaCode, status, description, id } = req.body || {};
        const boxesRef = db.collection('boxes');

        // If an explicit box id is provided, update only that box
        if (id) {
            const ref = boxesRef.doc(id);
            const doc = await ref.get();
            if (!doc.exists) return res.status(404).json({ error: 'Box not found' });
            await ref.update({ status: status || 'Normal', description: description || '' });
            return res.json({ success: true, updated: 1 });
        }

        // Otherwise require areaCode and update all matching boxes
        if (!areaCode || !/^\d{2}$/.test(areaCode)) return res.status(400).json({ error: 'areaCode must be 2 digits when no box id is provided' });
        const snap = await boxesRef.where('areaId', '==', areaCode).get();
        if (snap.empty) return res.json({ success: true, updated: 0 });
        const batch = db.batch();
        snap.docs.forEach(doc => {
            const ref = boxesRef.doc(doc.id);
            batch.update(ref, { status: status || 'Normal', description: description || '' });
        });
        await batch.commit();
        return res.json({ success: true, updated: snap.docs.length });
    } catch (e) {
        console.error('Failed to report boxes:', e);
        res.status(500).json({ error: e.message });
    }
});

// Get parcels optionally filtered by areaId (ordered by date or createdAt desc)
app.get('/api/parcels', verifyAuth, async (req, res) => {
    try {
        const areaId = req.query.areaId;
        const serialQuery = req.query.serial;
        let parcelsRef = db.collection('parcels');
        // If serial query provided, normalize it to stored serial format
        if (serialQuery) {
            let targetSerial = String(serialQuery).replace(/\D/g, '');
            if (areaId && /^[0-9]{1,8}$/.test(targetSerial)) {
                targetSerial = `${areaId}${targetSerial.padStart(8,'0')}`;
            } else {
                targetSerial = targetSerial.padStart(10,'0');
            }
            const snap = await parcelsRef.where('serialNumber', '==', targetSerial).get();
            const data = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            return res.json(data);
        }

        if (areaId) {
            // Fetch parcels for this areaId without orderBy (avoids needing composite indexes), then sort in-memory
            const snap = await parcelsRef.where('areaId', '==', areaId).get();
            let data = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            data.sort((a, b) => {
                const ta = a.date || a.createdAt || null;
                const tb = b.date || b.createdAt || null;
                const va = ta && ta.seconds ? ta.seconds * 1000 : (ta ? new Date(ta).getTime() : 0);
                const vb = tb && tb.seconds ? tb.seconds * 1000 : (tb ? new Date(tb).getTime() : 0);
                return vb - va;
            });
            return res.json(data);
        } else {
            // return recent parcels globally: fetch and sort by createdAt/date
            const snap = await parcelsRef.get();
            let data = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            data.sort((a, b) => {
                const ta = a.date || a.createdAt || null;
                const tb = b.date || b.createdAt || null;
                const va = ta && ta.seconds ? ta.seconds * 1000 : (ta ? new Date(ta).getTime() : 0);
                const vb = tb && tb.seconds ? tb.seconds * 1000 : (tb ? new Date(tb).getTime() : 0);
                return vb - va;
            });
            // limit to 100 most recent
            return res.json(data.slice(0, 100));
        }
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Signup endpoint - create Firebase Auth user via Admin SDK and a Firestore `users` document
app.post("/signup", async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ success: false, error: 'Missing email or password' });
    try {
        if (admin && typeof admin.auth === 'function') {
            // Create the user via Admin SDK
            const userRecord = await admin.auth().createUser({ email, password });
            const uid = userRecord.uid;

            // Create a Firestore document under `users/{uid}` with default fields
            await db.collection('users').doc(uid).set({
                address: '',
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
                email: email,
                name: '',
                phone: '',
                role: 'user',
                uid: uid
            });

            console.log(`Created user ${email} (${uid}) via Admin SDK`);
            return res.json({ success: true, user: email, uid });
        } else {
            // Admin SDK not available (mocked) — don't attempt client auth here
            return res.status(500).json({ success: false, error: 'Firebase Admin not available on server' });
        }
    } catch (error) {
        console.error('Error creating user:', error && error.message ? error.message : error);
        res.status(400).json({ success: false, error: error.message || String(error) });
    }
});

// Login endpoint
app.post("/login", (req, res) => {
    res.status(410).json({ success: false, error: 'Deprecated. Use Firebase client SDK to sign in and send ID token.' });
});

// Logout endpoint
app.post("/logout", (req, res) => {
    res.json({ success: true });
});

app.get("/p/", (req, res) => {
    res.sendFile(path.join(publicDir, "index.html"));
    if (!req.query || Object.keys(req.query).length === 0) {
        console.log("No query parameters found in request.");
    } else {
        
        const emailID = req.query.e;
        const code = req.query.c;

        const { decodeBase64 } = require('./utils/validators');

        // Validate email
        function isValidEmail(email) {
            var tempE = decodeBase64(email);
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            return emailRegex.test(tempE);
        }

        if (!isValidEmail(emailID)) {
            console.log("Invalid email address.");
            return res.status(400).send("Invalid email.");
        }
    }

});

if (require.main === module) {
    app.listen(port, () => {
        console.log(`Server is running on port ${port}`);
    });
}

module.exports = app;
