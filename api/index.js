const app = require('express')();
const Client = require('@emailjs/nodejs');
require('dotenv').config();
const { createCanvas, loadImage } = require('canvas');
const QRCode = require('qrcode');

const port = process.env.PORT || 8080;

app.get("/", (req, res) => {
    res.sendFile(__dirname + "/index.html");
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

app.listen(port);

