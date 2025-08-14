"use client";
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useProtectedRoute } from '../../lib/protected-route';
import { useAuth } from '../../lib/auth-context';
import { getFirebaseAuth } from '../../lib/firebase';

export default function ProfilePage() {
  const [profile, setProfile] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const { idToken, loading: authLoading, user } = useAuth();
  useProtectedRoute();

  useEffect(() => {
    (async () => {
      try {
        if (authLoading) return; // wait for auth state
        if (!idToken) { router.replace('/auth'); return; }
        // First attempt
        let res = await fetch(process.env.NEXT_PUBLIC_API_BASE + '/api/profile', {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        // If unauthorized, refresh token once and retry
        if (res.status === 401 && user) {
          const fresh = await user.getIdToken(true);
          localStorage.setItem('idToken', fresh);
          res = await fetch(process.env.NEXT_PUBLIC_API_BASE + '/api/profile', {
            headers: { Authorization: `Bearer ${fresh}` },
          });
        }
        if (!res.ok) throw new Error(`Failed to load profile (${res.status})`);
        const data = await res.json();
        setProfile(data);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    })();
  }, [authLoading, idToken, user, router]);

  async function save() {
    // Prefer latest token from context; refresh once if needed
    let token = idToken || localStorage.getItem('idToken') || undefined;
    // Build payload with only non-empty fields to satisfy Zod min(1) and optional keys
    const payload: Record<string, any> = {};
    const name = (profile.name ?? '').toString().trim();
    const address = (profile.address ?? '').toString().trim();
    const phone = (profile.phone ?? '').toString().trim();
    if (name) payload.name = name;
    if (address) payload.address = address;
    if (phone) payload.phone = phone;
    if (profile.theme === 'light' || profile.theme === 'dark') payload.theme = profile.theme;
    if (typeof profile.notifications === 'boolean') payload.notifications = profile.notifications;

    let res = await fetch(process.env.NEXT_PUBLIC_API_BASE + '/api/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    if (res.status === 401 && getFirebaseAuth().currentUser) {
      const fresh = await getFirebaseAuth().currentUser!.getIdToken(true);
      localStorage.setItem('idToken', fresh);
      res = await fetch(process.env.NEXT_PUBLIC_API_BASE + '/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${fresh}` },
        body: JSON.stringify(payload),
      });
    }
    if (!res.ok) {
      try {
        const err = await res.json();
        alert(`Save failed: ${err?.error || res.statusText}`);
      } catch {
        alert('Save failed');
      }
      return;
    }
  }

  if (loading) return <div className="card"><div className="card-body">Loading…</div></div>;
  return (
    <div className="hero" style={{ maxWidth: 720 }}>
      <section className="card">
        <div className="card-body">
          <h1 className="mb-4">Profile</h1>
          <div className="stack">
            <div className="stack">
              <label className="label">Name</label>
              <input className="input" value={profile.name || ''} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
            </div>
            <div className="stack">
              <label className="label">Address</label>
              <input className="input" value={profile.address || ''} onChange={(e) => setProfile({ ...profile, address: e.target.value })} />
            </div>
            <div className="stack">
              <label className="label">Phone</label>
              <input className="input" value={profile.phone || ''} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
            </div>
            <div>
              <button className="btn btn-primary" onClick={save}>Save</button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
