#!/usr/bin/env node
// Simple smoke test: boot the app in test mode (auth bypass), hit endpoints, print small outputs
process.env.NODE_ENV = process.env.NODE_ENV || 'test';
process.env.FIREBASE_BYPASS_AUTH = '1';

const http = require('http');
const app = require('../src/index');

const port = process.env.SMOKE_PORT ? Number(process.env.SMOKE_PORT) : 8081;

function get(path) {
  return new Promise((resolve, reject) => {
    http.get({ hostname: '127.0.0.1', port, path }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    }).on('error', reject);
  });
}

const server = app.listen(port, async () => {
  try {
    const health = await get('/health');
    console.log('HEALTH', health.status, health.body);

    const pc0110 = await get('/api/postcodes?search=0110&limit=5');
    console.log('PC_0110', pc0110.status, pc0110.body.slice(0, 300));

    const pcCity = await get('/api/postcodes?search=whangarei&limit=5');
    console.log('PC_WHANGAREI', pcCity.status, pcCity.body.slice(0, 300));
  } catch (e) {
    console.error('SMOKE ERR', e && e.message ? e.message : e);
    process.exitCode = 1;
  } finally {
    server.close(() => process.exit());
  }
});

server.on('error', (e) => {
  console.error('Server failed to start:', e && e.message ? e.message : e);
  process.exit(1);
});
