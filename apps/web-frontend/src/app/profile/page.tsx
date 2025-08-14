"use client";
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useProtectedRoute } from '../../lib/protected-route';

export default function ProfilePage() {
  const [profile, setProfile] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  useProtectedRoute();

  useEffect(() => {
    (async () => {
      try {
  const token = localStorage.getItem('idToken');
  if (!token) { router.replace('/auth'); return; }
        if (!token) throw new Error('Not authenticated');
        const res = await fetch(process.env.NEXT_PUBLIC_API_BASE + '/api/profile', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        setProfile(data);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function save() {
    const token = localStorage.getItem('idToken');
    const res = await fetch(process.env.NEXT_PUBLIC_API_BASE + '/api/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(profile),
    });
    if (!res.ok) alert('Save failed');
  }

  if (loading) return <main style={{ padding: 24 }}>Loading…</main>;
  return (
    <main style={{ padding: 24 }}>
      <h1>Profile</h1>
      <div>
        <label>Name</label>
        <input value={profile.name || ''} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
      </div>
      <div>
        <label>Address</label>
        <input value={profile.address || ''} onChange={(e) => setProfile({ ...profile, address: e.target.value })} />
      </div>
      <div>
        <label>Phone</label>
        <input value={profile.phone || ''} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
      </div>
      <button onClick={save}>Save</button>
    </main>
  );
}
