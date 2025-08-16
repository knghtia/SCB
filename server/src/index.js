require('dotenv').config();
const firebase = require('firebase/compat/app');
require('firebase/compat/auth');
const express = require('express');
const app = express();
const path = require('path');
const Client = require('@emailjs/nodejs');
const { createCanvas, loadImage } = require('canvas');
const QRCode = require('qrcode');

// --- Firebase Admin SDK (centralized) ---
const admin = require('./config/firebaseAdmin');
const db = admin.firestore();

const firebaseConfig = {
    apiKey: process.env.API_KEY,
    authDomain: process.env.AUTH_DOMAIN,
    projectId: process.env.PROJECT_ID,
    storageBucket: process.env.STORAGE_BUCKET,
    messagingSenderId: process.env.MESSAGING_SENDER_ID,
    appId: process.env.APP_ID,
    measurementId: process.env.MEASUREMENT_ID
};
let auth = null;
if (process.env.NODE_ENV !== 'test') {
    if (!firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
    }
    auth = firebase.auth();
} else {
    // Minimal mock auth for tests (not used by health endpoint)
    auth = {
        createUserWithEmailAndPassword: async () => ({}),
        signInWithEmailAndPassword: async () => ({}),
        signOut: async () => ({})
    };
}

const port = process.env.PORT || 8080;

app.use(express.json());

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

app.post("/api/email-key", (req, res) =>{
    res.json({key: process.env.PUBLICKEY});
});


// Get user profile by email
app.get('/api/profile/:email', async (req, res) => {
    try {
        const usersRef = db.collection('users');
        const snap = await usersRef.where('email', '==', req.params.email).get();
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
app.delete('/api/boxes/:id', async (req, res) => {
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
app.post('/api/profile/:email', async (req, res) => {
    try {
        const usersRef = db.collection('users');
        const snap = await usersRef.where('email', '==', req.params.email).get();
        if (snap.empty) return res.status(404).json({ error: 'User not found' });
        const uid = snap.docs[0].id;
        await db.collection('users').doc(uid).set({
            ...req.body,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Get user history by email (find UID first, use 'parcels' collection)
app.get('/api/history/:email', async (req, res) => {
    try {
        const usersRef = db.collection('users');
        const snap = await usersRef.where('email', '==', req.params.email).get();
        if (snap.empty) return res.json([]);
        const uid = snap.docs[0].id;
        const parcelsSnap = await db.collection('parcels').where('recipientId', '==', uid).get();
        const data = parcelsSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        res.json(data);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Add history entry by email (find UID first, add to 'parcels' collection)
app.post('/api/history/:email', async (req, res) => {
    try {
        const usersRef = db.collection('users');
        const snap = await usersRef.where('email', '==', req.params.email).get();
        if (snap.empty) return res.status(404).json({ error: 'User not found' });
        const uid = snap.docs[0].id;
        await db.collection('parcels').add({
            ...req.body,
            recipientId: uid,
            date: admin.firestore.FieldValue.serverTimestamp()
        });
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Update user profile by uid
app.post('/api/profile/:uid', async (req, res) => {
    try {
        await db.collection('users').doc(req.params.uid).set({
            ...req.body,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Get user history by uid
app.get('/api/history/:uid', async (req, res) => {
    try {
        const snap = await db.collection('users').doc(req.params.uid).collection('history').orderBy('date', 'desc').get();
        const data = snap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        res.json(data);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Add history entry by uid
app.post('/api/history/:uid', async (req, res) => {
    try {
        await db.collection('users').doc(req.params.uid).collection('history').add({
            action: req.body.action,
            date: admin.firestore.FieldValue.serverTimestamp()
        });
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Add new parcel to 'parcels' collection
app.post('/api/parcels', async (req, res) => {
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
            createdAt: createdAt === 'FIREBASE_TIMESTAMP' ? admin.firestore.FieldValue.serverTimestamp() : createdAt,
            deliveredAt: deliveredAt === 'FIREBASE_TIMESTAMP' ? admin.firestore.FieldValue.serverTimestamp() : deliveredAt,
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
app.get('/api/boxes', async (req, res) => {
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
                // Fetch parcels for this area without orderBy (avoids composite-index requirements),
                // then sort in-memory by date or createdAt and pick the most recent one.
                const parcelsSnap = await db.collection('parcels')
                    .where('areaId', '==', areaId)
                    .get();
                if (!parcelsSnap.empty) {
                    const parcels = parcelsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
                    parcels.sort((a, b) => {
                        const ta = a.date || a.createdAt || null;
                        const tb = b.date || b.createdAt || null;
                        const va = ta && ta.seconds ? ta.seconds * 1000 : (ta ? new Date(ta).getTime() : 0);
                        const vb = tb && tb.seconds ? tb.seconds * 1000 : (tb ? new Date(tb).getTime() : 0);
                        return vb - va;
                    });
                    const p = parcels[0];
                    b.recentDeliveryCreatedAt = p.createdAt || p.date || null;
                } else {
                    b.recentDeliveryCreatedAt = null;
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
app.post('/api/boxes', async (req, res) => {
    try {
        const { areaCode } = req.body || {};
        if (!areaCode || !/^\d{2}$/.test(areaCode)) return res.status(400).json({ error: 'areaCode must be 2 digits' });

        // Use a per-area counter document to atomically allocate a seq number
        const counterRef = db.collection('counters').doc(`boxes_${areaCode}`);
        const result = await db.runTransaction(async (tx) => {
            const counterDoc = await tx.get(counterRef);
            const lastSeq = counterDoc.exists ? (counterDoc.data().lastSeq || 0) : 0;
            const newSeq = lastSeq + 1;
            tx.set(counterRef, { lastSeq: newSeq }, { merge: true });

            // serialNumber for boxes is the seq padded to 8 digits (e.g. '00000004').
                const serial8 = newSeq.toString().padStart(8, '0');
                // For boxes we store the serial as the 8-digit seq only.
                const serialNumber = serial8; // '00000004'
                // Document ID format: AA-00000001 (areaCode - seq padded to 8)
                const docId = `${areaCode}-${serial8}`;
            const boxRef = db.collection('boxes').doc(docId);
            const data = {
                areaCode,
                areaId: areaCode,
                seq: newSeq,
                status: 'Normal',
                description: '',
                serialNumber,
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
                type: 'SCB'
            };
            tx.set(boxRef, data);
            return { id: boxRef.id, ...data };
        });

        res.json({ success: true, box: result });
    } catch (e) {
        console.error('Failed to create box:', e);
        res.status(500).json({ error: e.message });
    }
});

// Report: update status + description for all boxes matching an areaCode
app.post('/api/boxes/report', async (req, res) => {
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
app.get('/api/parcels', async (req, res) => {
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
app.post("/login", async (req, res) => {
    const { email, password } = req.body;
    try {
        const userCredential = await auth.signInWithEmailAndPassword(email, password);
        console.log("Logged in as " + userCredential.user.email);
        res.json({ success: true, user: userCredential.user.email });
    } catch (error) {
        console.error("Error:", error.message);
        res.status(400).json({ success: false, error: error.message });
    }
});

// Logout endpoint
app.post("/logout", async (req, res) => {
    try {
        await auth.signOut();
        console.log("Logged out");
        res.json({ success: true });
    } catch (error) {
        console.error("Error:", error.message);
        res.status(400).json({ success: false, error: error.message });
    }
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
