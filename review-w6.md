### Authentication & Authorization Review: Gaps and Fixes

#### 1. **Current Gaps**

**Server Side:**
- The server uses Firebase Admin SDK for user creation (`/signup`) but does not verify Firebase ID tokens on protected endpoints.
- The `/login` endpoint uses `firebase.auth().signInWithEmailAndPassword` (client SDK), which is not recommended for server-side use and does not return a Firebase ID token for session management.
- No middleware exists to check the `Authorization` header for a Firebase ID token on API routes.
- No role-based access control is enforced on sensitive endpoints (e.g., admin actions).

**Client Side:**
- The frontend does not use the Firebase JS SDK for authentication. Instead, it sends credentials to `/login` and `/signup` endpoints, which is not secure or standard for Firebase Auth.
- The client stores only the email/uid in `localStorage` as `authToken`, not a real Firebase ID token.
- API requests do not include a valid Firebase ID token in the `Authorization` header.
- There is no session refresh or token expiration handling.

---

#### 2. **What Needs to Be Supplemented**

**A. Server:**
- Add middleware to verify Firebase ID tokens on all protected API endpoints.
- Remove use of `firebase.auth().signInWithEmailAndPassword` on the server; instead, expect the client to authenticate and send the ID token.
- Use the Admin SDK only for privileged actions (e.g., user creation, role assignment).
- Enforce role-based access control using custom claims or a `role` field in Firestore.

**B. Client:**
- Use the Firebase JS SDK for all authentication (register, login, logout).
- After login/register, get the ID token via `firebase.auth().currentUser.getIdToken()`.
- Send the ID token in the `Authorization: Bearer <token>` header for all API requests.
- Handle token refresh and sign-out properly.
- Update UI based on authentication state.

---

#### 3. **How to Fix**

**A. Server Middleware Example (Express):**
```js
// server/src/middleware/auth.js
const admin = require('../config/firebaseAdmin');

async function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }
  const idToken = authHeader.split(' ')[1];
  try {
    const decoded = await admin.auth().verifyIdToken(idToken);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}
module.exports = authenticateToken;
```
- Use this middleware on all protected routes: `app.use('/api', authenticateToken);`

**B. Client Auth Example:**
```js
// In your public JS (after including Firebase SDK)
firebase.auth().onAuthStateChanged(async (user) => {
  if (user) {
    const token = await user.getIdToken();
    localStorage.setItem('authToken', token);
    // Use token in API requests
  } else {
    localStorage.removeItem('authToken');
  }
});

// For API requests:
const token = localStorage.getItem('authToken');
fetch('/api/some-protected-route', {
  headers: { 'Authorization': 'Bearer ' + token }
});
```

**C. Remove `/login` and `/signup` endpoints from the server for direct credential handling.**  
- Let the client handle authentication with Firebase Auth SDK.
- The server should only verify tokens and manage user data.

---

### **Summary Table**

| Area      | Current State | What to Add/Change |
|-----------|--------------|--------------------|
| Server    | No token verification, uses client SDK for login | Add token verification middleware, remove client SDK login, enforce roles |
| Client    | No Firebase SDK for auth, no ID token in requests | Use Firebase SDK, send ID token in `Authorization` header, handle session state |