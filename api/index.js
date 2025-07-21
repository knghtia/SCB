const express = require('express');
const app = express();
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

app.get("/", (req, res) => {
    res.sendFile(__dirname + "/index.html");
});

app.get("/home", (req, res) => {

    res.sendFile(__dirname + "/register.html");

});

app.get("/profile", (req, res) => {

    res.sendFile(__dirname + "/profile.html");

});

app.get("/qr", (req, res) =>{

    res.sendFile(__dirname + "/qr.html")

})

// Signup endpoint
app.post("/signup", async (req, res) => {
    const { email, password } = req.body;
    try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        console.log("Signed up as " + userCredential.user.email);
        genInitQRCode(userCredential.user.email);
        res.json({ success: true, user: userCredential.user.email });
    } catch (error) {
        console.error("Error:", error.message);
        // THIS IS TEMP FIX THIS 
        try {
            console.log("Signed up as " + userCredential.user.email);
            genInitQRCode(userCredential.user.email);
            res.json({ success: true, user: userCredential.user.email });
        } catch (error) {
            console.error("Error 2:", error.message);
            res.status(400).json({ success: false, error: error.message });
        }
        res.status(400).json({ success: false, error: error.message });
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

    res.sendFile(__dirname + "/index.html");
    console.log(req.query.email + " " + req.query.code);
    var emailID = req.query.email;
    var code = req.query.code;

    function isValidEmail(email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    }

    if (!isValidEmail(emailID)) {
        console.log("Invalid email address.");
        // Optionally, handle invalid email (e.g., show error, stop execution)
    }
    else {

        var keyCanvas = createCanvas(200, 200);

        QRCode.toCanvas(keyCanvas, code, function (error) {
            if (error) console.error(error)
        })

        var passcode = keyCanvas.toDataURL('image/png');

        var params = {
            email: emailID,
            passcode: passcode,
        }

        Client.send("service_agd4kkq", "template_oelx3l9", params, {
            publicKey: process.env.PUBLICKEY,
            privateKey: process.env.PRIVATEKEY,
        })
            .then((response) => {
                console.log('SUCCESS!', response.status, response.text);
            },
                (err) => {
                    console.log('FAILED...', err);
                    
                },
            );

    }
});

app.listen(port, () => {
    console.log(`Server is running on port ${port}`);
});

async function genInitQRCode(email) {

    var canvas = createCanvas(200, 200);

    QRCode.toCanvas(canvas, email, function (error) {
        if (error) console.error(error)
        console.log('success!');
    })

    var passcode = canvas.toDataURL('image/png');

    var params = {
        email: email,
        passcode: passcode,
    }

    Client.send("service_agd4kkq", "template_cs45zyc", params, {
        publicKey: process.env.PUBLICKEY,
        privateKey: process.env.PRIVATEKEY,
    })
        .then((response) => {
            console.log('SUCCESS!', response.status, response.text);
        },
            (err) => {
                console.log('FAILED...', err);
            },
        );

}