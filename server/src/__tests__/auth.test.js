

describe('Firebase Auth Middleware', () => {
  let app, authenticateToken, request;
  beforeAll(() => {
    jest.resetModules();
    jest.doMock('../config/firebaseAdmin', () => ({
      auth: () => ({
        verifyIdToken: jest.fn(token => {
          if (token === 'valid-token') return Promise.resolve({ uid: 'testuid', email: 'test@example.com' });
          throw new Error('Invalid token');
        })
      })
    }), { virtual: true });
    authenticateToken = require('../middleware/auth');
    const express = require('express');
    request = require('supertest');
    app = express();
    app.use(authenticateToken);
    app.get('/api/test', (req, res) => {
      res.json({ user: req.user });
    });
  });

  afterAll(() => {
    jest.resetModules();
  });

  it('should allow requests with a valid token', async () => {
    const res = await request(app)
      .get('/api/test')
      .set('Authorization', 'Bearer valid-token');
    expect(res.statusCode).toBe(200);
    expect(res.body.user).toHaveProperty('uid', 'testuid');
  });

  it('should reject requests with an invalid token', async () => {
    const res = await request(app)
      .get('/api/test')
      .set('Authorization', 'Bearer invalid-token');
    expect(res.statusCode).toBe(401);
    expect(res.body).toHaveProperty('error');
  });

  it('should reject requests with no Authorization header', async () => {
    const res = await request(app)
      .get('/api/test');
    expect(res.statusCode).toBe(401);
    expect(res.body).toHaveProperty('error');
  });
});
