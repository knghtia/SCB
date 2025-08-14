"use client";
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useProtectedRoute } from '../../lib/protected-route';

export default function HistoryPage() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  useProtectedRoute();

  useEffect(() => {
    (async () => {
      try {
  const token = localStorage.getItem('idToken');
  if (!token) { router.replace('/auth'); return; }
        const res = await fetch(process.env.NEXT_PUBLIC_API_BASE + '/api/history', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        setItems(data);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <main style={{ padding: 24 }}>Loading…</main>;

  return (
    <main style={{ padding: 24 }}>
      <h1>History</h1>
      <ul>
        {items.map((x) => (
          <li key={x.id}>{x.qrKeyId || x.action || 'entry'} — {x.areaId || ''}</li>
        ))}
      </ul>
    </main>
  );
}
