const app = require('express')();
const nodemailer = require('nodemailer');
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

    if (!isValidEmail(emailID)) console.log("Invalid email address.");
    else {

        var keyCanvas = createCanvas(200, 200);

        QRCode.toCanvas(keyCanvas, code, function (error) {
            if (error) console.error(error)
        })

        var passcode = keyCanvas.toDataURL('image/png');

        // send qr code email
        const base64Data = passcode.split(',')[1];
        const imgBuffer = Buffer.from(base64Data, 'base64');

        // Set up Nodemailer transporter
        const transporter = nodemailer.createTransport({
            service: 'gmail', // or another provider
            auth: {
                user: process.env.EMAIL,
                pass: process.env.APPKEY,
            },
            connectionTimeout: 30_000,
            greetingTimeout: 15_000,
        });

        // Compose email
        const mailOptions = {
            from: `"QR Bot" <${process.env.EMAIL}>`,
            to: emailID,
            subject: 'Your QR Code',
            html: `<p>Your parcel has been delivered!<br>Here is your QR code:</p>
                <img src="cid:qrcode" /><br>
                <p>Thank you for using Smart Courier Box!</p>`,
            attachments: [
                {
                    filename: 'qrcode.png',
                    content: imgBuffer,
                    cid: 'qrcode',
                    contentType: 'image/png',
                }
            ]
        };

        // Send email
        transporter.sendMail(mailOptions, (error, info) => {
            if (error) {
                console.error('Error sending email:', error);
            } else {
                console.log('Email sent:', info.response);
            }
        });

    }
});

app.listen(port);

