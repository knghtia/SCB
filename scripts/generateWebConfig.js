#!/usr/bin/env node
// Generates public/config.json with the Firebase web config from environment variables
const fs = require('fs');
const path = require('path');

// Allow loading .env from repo root for local dev
try { require('dotenv').config(); } catch (e) {}

const cfg = {
  apiKey: process.env.API_KEY || '',
  authDomain: process.env.AUTH_DOMAIN || '',
  projectId: process.env.PROJECT_ID || '',
  storageBucket: process.env.STORAGE_BUCKET || '',
  messagingSenderId: process.env.MESSAGING_SENDER_ID || '',
  appId: process.env.APP_ID || '',
  measurementId: process.env.MEASUREMENT_ID || ''
};

const outDir = path.join(process.cwd(), 'public');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, 'config.json');

fs.writeFileSync(outPath, JSON.stringify(cfg, null, 2), { encoding: 'utf8' });
console.log('Wrote', outPath);