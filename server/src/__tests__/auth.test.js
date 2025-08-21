const request = require('supertest');
const app = require('../index');

describe('Auth middleware', () => {
  it('should reject protected route without Authorization header', async () => {
    const res = await request(app).get('/api/boxes');
    expect(res.statusCode).toBe(401);
    expect(res.body).toHaveProperty('error');
  });

  it('should allow health endpoint without auth', async () => {
    const res = await request(app).get('/health');
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('status', 'ok');
  });
});
