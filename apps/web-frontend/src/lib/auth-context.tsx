"use client";
import React, { createContext, useContext, useEffect, useState } from 'react';
import { getFirebaseAuth } from './firebase';
import { onIdTokenChanged, signOut, User } from 'firebase/auth';

type AuthState = {
  user: User | null;
  idToken: string | null;
  loading: boolean;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState>({ user: null, idToken: null, loading: true, logout: async () => {} });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const auth = getFirebaseAuth();
    const unsub = onIdTokenChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        const token = await u.getIdToken();
        setIdToken(token);
        localStorage.setItem('idToken', token);
      } else {
        setIdToken(null);
        localStorage.removeItem('idToken');
      }
      setLoading(false);
    });
    // Optional refresh every 30 minutes
    const interval = setInterval(async () => {
      if (auth.currentUser) {
        const token = await auth.currentUser.getIdToken(true);
        setIdToken(token);
        localStorage.setItem('idToken', token);
      }
    }, 30 * 60 * 1000);
    return () => { unsub(); clearInterval(interval); };
  }, []);

  async function logout() {
    await signOut(getFirebaseAuth());
    setUser(null);
    setIdToken(null);
    localStorage.removeItem('idToken');
  }

  return (
    <AuthContext.Provider value={{ user, idToken, loading, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
