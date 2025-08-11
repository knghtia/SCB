const express = require('express');
const app = express();
const cors = require('cors');
app.use(cors());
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

// Signup endpoint
app.post("/signup", async (req, res) => {
    const { email, password } = req.body;
    try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        console.log("Signed up as " + userCredential.user.email);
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

// Endpoint to return public EmailJS API key
app.post("/api/send-qr", (req, res) => {
    if (req.body && req.body.action === "getPublicKey") {
        // Only return the public key, never the private key
        const publicKey = process.env.PUBLICKEY;
        if (publicKey) {
            res.json({ publicKey });
        } else {
            res.status(500).json({ error: "Public API key not set" });
        }
    } else {
        res.status(400).json({ error: "Invalid request" });
    }
});

app.listen(port, () => {
    console.log(`Server is running on port ${port}`);
});
