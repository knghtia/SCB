import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';

function getFirebaseConfig() {
  // Prefer explicit public envs; fail fast with clear guidance
  const cfg = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  } as Record<string, string | undefined>;

  const missing = Object.entries(cfg)
    .filter(([, v]) => !v)
    .map(([k]) => k);

  if (missing.length) {
    const msg = `Missing Firebase env vars: ${missing.join(', ')}. ` +
      `Copy apps/web-frontend/.env.example to .env.local and paste values from Firebase Console → Project settings → General → Your apps (Web).`;
    // Throwing ensures clear surfacing in Next error overlay
    throw new Error(msg);
  }
  return cfg as {
    apiKey: string;
    authDomain: string;
    projectId: string;
    storageBucket: string;
    messagingSenderId: string;
    appId: string;
  };
}

export function getFirebaseAuth() {
  const app = getApps().length ? getApps()[0] : initializeApp(getFirebaseConfig());
  return getAuth(app);
}
