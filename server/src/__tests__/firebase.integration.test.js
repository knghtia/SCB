const request = require('supertest');
const firebase = require('firebase/compat/app');
require('firebase/compat/auth');
const app = require('../..'); // Your Express app

// Use your real Firebase config here or load from env
const firebaseConfig = {
  apiKey: process.env.API_KEY,
  authDomain: process.env.AUTH_DOMAIN,
  projectId: process.env.PROJECT_ID,
  // ...other config as needed
};

const hasFirebaseConfig = !!process.env.API_KEY && !!process.env.PROJECT_ID;

const describeIf = (condition) => condition ? describe : describe.skip;

describeIf(hasFirebaseConfig)('Real Firebase Integration', () => {
  let idToken, testEmail, testPassword, user;

  beforeAll(async () => {
    if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
    testEmail = `testuser_${Date.now()}@example.com`;
    testPassword = 'TestPassword123!';
    // Create user
    user = await firebase.auth().createUserWithEmailAndPassword(testEmail, testPassword);
    idToken = await user.user.getIdToken();
  });

  afterAll(async () => {
    if (user && user.user) {
      await user.user.delete();
    }
    await firebase.auth().signOut();
  });

  it('should access a protected API with a real Firebase ID token', async () => {
    const res = await request(app)
      .get('/api/profile/' + encodeURIComponent(testEmail))
      .set('Authorization', 'Bearer ' + idToken);
    expect(res.statusCode).toBe(200);
    // ...more assertions as needed
  });

  // Add more tests for other endpoints as needed
});
