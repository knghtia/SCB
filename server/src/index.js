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
            serialNumber
        });
        res.json({ success: true });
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
