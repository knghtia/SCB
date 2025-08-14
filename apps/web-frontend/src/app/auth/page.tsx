"use client";
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { getFirebaseAuth } from '../../lib/firebase';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import { useAuth } from '../../lib/auth-context';

export default function AuthPage() {
  const { logout } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState('');

  async function login() {
    try {
      const auth = getFirebaseAuth();
      const cred = await signInWithEmailAndPassword(auth, email, password);
      const token = await cred.user.getIdToken();
      localStorage.setItem('idToken', token);
      setStatus('Logged in');
      router.push('/profile');
    } catch (e: any) {
      setStatus(e.message || 'Login failed');
    }
  }

  async function register() {
    try {
      const auth = getFirebaseAuth();
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      const token = await cred.user.getIdToken();
      localStorage.setItem('idToken', token);
      setStatus('Registered');
      router.push('/profile');
    } catch (e: any) {
      setStatus(e.message || 'Registration failed');
    }
  }

  // logout provided by context, ensures Firebase signOut

  return (
    <main style={{ padding: 24 }}>
      <h1>Auth</h1>
      <div style={{ display: 'grid', gap: 8, maxWidth: 360 }}>
        <input placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input placeholder="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={login}>Login</button>
          <button onClick={register}>Register</button>
          <button onClick={logout}>Logout</button>
        </div>
        <div>{status}</div>
      </div>
      <div style={{ marginTop: 16 }}>
        <a href="/profile">Go to Profile</a>
      </div>
    </main>
  );
}
