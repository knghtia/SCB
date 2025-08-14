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
    <div className="hero" style={{ maxWidth: 520 }}>
      <section className="card">
        <div className="card-body">
          <h1 className="mb-4">Sign in</h1>
          <form className="stack" onSubmit={(e) => { e.preventDefault(); login(); }}>
            <div className="stack">
              <label className="label" htmlFor="email">Email</label>
              <input id="email" className="input" placeholder="email@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="stack">
              <label className="label" htmlFor="password">Password</label>
              <input id="password" className="input" placeholder="••••••••" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <div className="row">
              <button type="submit" className="btn btn-primary">Login</button>
              <button type="button" className="btn" onClick={register}>Register</button>
              <button type="button" className="btn" onClick={logout}>Logout</button>
            </div>
            <div className="muted" aria-live="polite">{status}</div>
          </form>
          <div className="mt-4">
            <a className="nav-link" href="/profile">Go to Profile</a>
          </div>
        </div>
      </section>
    </div>
  );
}
