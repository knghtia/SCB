const express = require('express');
const path = require('path');
const app = express();

app.use(express.static(path.join(__dirname, '../public')));

app.get('/p', (req, res) => {
  res.sendFile(path.join(__dirname, '../index.html'));
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../register.html'));
});

app.get('/home', (req, res) => {
  res.sendFile(path.join(__dirname, '../register.html'));
});

app.get('/profile', (req, res) => {
  res.sendFile(path.join(__dirname, '../profile.html'));
});

app.get('/qr', (req, res) => {
  res.sendFile(path.join(__dirname, '../qr.html'));
});

// Add more routes as needed for other static pages

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Frontend server running on port ${port}`);
});
