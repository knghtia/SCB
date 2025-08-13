// --- API endpoints for profile and history ---
const { getFirestore, doc, getDoc, setDoc, collection, addDoc, getDocs, query, orderBy, serverTimestamp } = require('firebase/firestore');
const express = require('express');
const app = express();
const path = require('path');
const Client = require('@emailjs/nodejs');
require('dotenv').config();
const { createCanvas, loadImage } = require('canvas');
const QRCode = require('qrcode');
const firebase = require('firebase/app');
const { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } = require('firebase/auth');
require('firebase/auth');

const port = process.env.PORT || 8080;

app.use(express.json());

const firebaseConfig = {
    apiKey: process.env.API_KEY,
    authDomain: process.env.AUTH_DOMAIN,
    projectId: process.env.PROJECT_ID,
    storageBucket: process.env.STORAGE_BUCKET,
    messagingSenderId: process.env.MESSAGING_SENDER_ID,
    appId: process.env.APP_ID,
    measurementId: process.env.MEASUREMENT_ID
};

firebase.initializeApp(firebaseConfig);
const auth = getAuth(firebase.getApp());
const db = getFirestore(firebase.getApp());

app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "public/register.html"));
});

app.get("/home", (req, res) => {
    res.sendFile(path.join(__dirname, "public/register.html"));

});

app.get("/profile", (req, res) => {
    res.sendFile(path.join(__dirname, "public/profile.html"));

});

app.get("/qr", (req, res) =>{
    res.sendFile(path.join(__dirname, "public/qr.html"));

})

app.get("/data", (req, res) =>{
    res.sendFile(path.join(__dirname, "public/data.html"));

})

app.get("/history", (req, res) =>{
    res.sendFile(path.join(__dirname, "public/history.html"));

})

app.post("/api/email-key", (req, res) =>{
    res.json({key: process.env.PUBLICKEY});
});


// Get user profile
// Get user profile by email, then use UID for all DB calls
const { where } = require('firebase/firestore');
app.get('/api/profile/:email', async (req, res) => {
    try {
        const usersRef = collection(db, 'users');
        const q = query(usersRef, where('email', '==', req.params.email));
        const snap = await getDocs(q);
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
        const usersRef = collection(db, 'users');
        const q = query(usersRef, where('email', '==', req.params.email));
        const snap = await getDocs(q);
        if (snap.empty) return res.status(404).json({ error: 'User not found' });
        const uid = snap.docs[0].id;
        await setDoc(doc(db, 'users', uid), {
            ...req.body,
            updatedAt: serverTimestamp()
        }, { merge: true });
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Get user history by email (find UID first, use 'parcels' collection)
app.get('/api/history/:email', async (req, res) => {
    try {
        const usersRef = collection(db, 'users');
        const q = query(usersRef, where('email', '==', req.params.email));
        const snap = await getDocs(q);
        if (snap.empty) return res.json([]);
        const uid = snap.docs[0].id;
        const parcelsQ = query(collection(db, 'parcels'), where('recipientId', '==', uid));
        const parcelsSnap = await getDocs(parcelsQ);
        const data = parcelsSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        res.json(data);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Add history entry by email (find UID first, add to 'parcels' collection)
app.post('/api/history/:email', async (req, res) => {
    try {
        const usersRef = collection(db, 'users');
        const q = query(usersRef, where('email', '==', req.params.email));
        const snap = await getDocs(q);
        if (snap.empty) return res.status(404).json({ error: 'User not found' });
        const uid = snap.docs[0].id;
        await addDoc(collection(db, 'parcels'), {
            ...req.body,
            recipientId: uid,
            date: serverTimestamp()
        });
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Update user profile
app.post('/api/profile/:uid', async (req, res) => {
    try {
        await setDoc(doc(db, 'users', req.params.uid), {
            ...req.body,
            updatedAt: serverTimestamp()
        }, { merge: true });
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Get user history
app.get('/api/history/:uid', async (req, res) => {
    try {
        const q = query(collection(db, 'users', req.params.uid, 'history'), orderBy('date', 'desc'));
        const snap = await getDocs(q);
        const data = snap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        res.json(data);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Add history entry
app.post('/api/history/:uid', async (req, res) => {
    try {
        await addDoc(collection(db, 'users', req.params.uid, 'history'), {
            action: req.body.action,
            date: serverTimestamp()
        });
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Signup endpoint
app.post("/signup", async (req, res) => {
    const { email, password } = req.body;
    try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        console.log("Signed up as " + userCredential.user.email);
        res.json({ success: true, user: userCredential.user.email });
    } catch (error) {
        console.error("Error:", error.message);
    }
});

// Login endpoint
app.post("/login", async (req, res) => {
    const { email, password } = req.body;
    try {
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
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
        await signOut(auth);
        console.log("Logged out");
        res.json({ success: true });
    } catch (error) {
        console.error("Error:", error.message);
        res.status(400).json({ success: false, error: error.message });
    }
});

app.get("/p/", (req, res) => {
    res.sendFile(path.join(__dirname, "public/index.html"));
    if (!req.query || Object.keys(req.query).length === 0) {
        console.log("No query parameters found in request.");
    } else {
        
        const emailID = req.query.e;
        const code = req.query.c;

        // Validate email
        function isValidEmail(email) {
            var tempE = atob(email);
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            return emailRegex.test(tempE);
        }

        if (!isValidEmail(emailID)) {
            console.log("Invalid email address.");
            return res.status(400).send("Invalid email.");
        }
    }

});

app.listen(port, () => {
    console.log(`Server is running on port ${port}`);
});
