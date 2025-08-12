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
// Serve static files from the public directory
app.use(express.static(path.join(__dirname, 'public')));

// Default route for homepage
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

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

app.post("/api/email-key", (req, res) =>{
    res.json({key: process.env.PUBLICKEY});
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
        console.log(req.query.e + " " + req.query.c);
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
