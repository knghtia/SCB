import admin from 'firebase-admin';
import { getEnv } from './env';

let initialized = false;

export function getAdminApp() {
  if (!initialized) {
    const env = getEnv();
    if (admin.apps.length === 0) {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId: env.FIREBASE_PROJECT_ID,
          clientEmail: env.FIREBASE_CLIENT_EMAIL,
          privateKey: env.FIREBASE_PRIVATE_KEY as string,
        }),
      });
    }
    initialized = true;
  }
  return admin.app();
}

export function getFirestore() {
  return getAdminApp().firestore();
}

export function getAuth() {
  return getAdminApp().auth();
}
