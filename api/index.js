const app = require('express')();
const nodemailer = require('nodemailer');
require('dotenv').config();
const { createCanvas, loadImage } = require('canvas');
const QRCode = require('qrcode');

const port = process.env.PORT || 8080;

app.get("/", (req, res) => {
    res.sendFile(__dirname + "/index.html");
});

app.get("/p/", async (req, res) => {

    res.sendFile(__dirname + "/index.html");
    var emailID = req.query.email;
    var code = req.query.code;

    function isValidEmail(email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    }

    if (!isValidEmail(emailID)) {
        console.log("Invalid email address.");
    }
    else {

        var keyCanvas = createCanvas(200, 200);
        await QRCode.toCanvas(keyCanvas, code)
        const passcode = keyCanvas.toDataURL('image/png');

        // Set up Nodemailer transporter
        const transporter = nodemailer.createTransport({
            port: 587,
            host: "smtp.gmail.com",
            auth: {
                user: process.env.EMAIL,
                pass: process.env.APPKEY,
            },
            connectionTimeout: 30_000,
            greetingTimeout: 15_000,
            secure: true,
        });

        const base64Data = passcode.split(',')[1];
        const imgBuffer = Buffer.from(base64Data, 'base64');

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

        await new Promise((resolve, reject) => {
            // send mail
            transporter.sendMail(mailOptions, (err, info) => {
                if (err) {
                    console.error(err);
                    reject(err);
                } else {
                    console.log(info);
                    resolve(info);
                }
            });
        });

    }

});

app.listen(port);
