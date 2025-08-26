const request = require('supertest');
const express = require('express');

// Use automatic module mocks from __mocks__ folder
jest.mock('../middleware/auth');
jest.mock('../config/firebaseAdmin');

const admin = require('../config/firebaseAdmin');
const app = require('../..'); // Assumes main app export

describe('API endpoints', () => {
  it('GET /health returns ok', async () => {
    const res = await request(app).get('/health');
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('status', 'ok');
  });

  it('GET /api/profile/:email returns user profile (empty)', async () => {
    const res = await request(app).get('/api/profile/test@example.com');
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({});
  });

  it('POST /api/profile/:email creates/updates user profile', async () => {
  // Seed a user with this email so the server can find and update it
  await admin.firestore().collection('users').add({ email: 'test@example.com' });
    const res = await request(app)
      .post('/api/profile/test@example.com')
      .send({ name: 'Test User', address: '123 Main', phone: '555-1234' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('success', true);
  });

  it('GET /api/boxes returns empty array', async () => {
    const res = await request(app).get('/api/boxes');
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('POST /api/boxes creates a box', async () => {
  // ensure areas collection exists (boxes transaction will query boxes by areaId)
  await admin.firestore().collection('areas').add({ area: 'Seed Area', areaCode: '12' });
  const res = await request(app)
      .post('/api/boxes')
      .send({ areaCode: '12' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('success', true);
    expect(res.body.box).toBeDefined();
  });

  it('POST /api/areas creates an area', async () => {
    const res = await request(app)
      .post('/api/areas')
      .send({ areaId: '12', area: 'Test Area' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('success', true);
  });

  it('POST /api/parcels creates a parcel', async () => {
  // ensure recipient user exists
  await admin.firestore().collection('users').add({ email: 'recipient@example.com', uid: 'testuid' });
  const res = await request(app)
      .post('/api/parcels')
      .send({ areaId: '12', serialNumber: '12345678', recipientId: 'testuid' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('success', true);
  });
});
