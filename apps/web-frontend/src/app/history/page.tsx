"use client";
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useProtectedRoute } from '../../lib/protected-route';
import { useAuth } from '../../lib/auth-context';
import { getFirebaseAuth } from '../../lib/firebase';

export default function HistoryPage() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const { idToken, loading: authLoading, user } = useAuth();
  useProtectedRoute();

  useEffect(() => {
    (async () => {
      try {
        if (authLoading) return; // wait for auth state
        if (!idToken) { router.replace('/auth'); return; }
        // First attempt
        let res = await fetch(process.env.NEXT_PUBLIC_API_BASE + '/api/history', {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        // If unauthorized, refresh token once and retry
        if (res.status === 401 && user) {
          const fresh = await user.getIdToken(true);
          localStorage.setItem('idToken', fresh);
          res = await fetch(process.env.NEXT_PUBLIC_API_BASE + '/api/history', {
            headers: { Authorization: `Bearer ${fresh}` },
          });
        }
        if (!res.ok) {
          let msg = `Request failed: ${res.status}`;
          try {
            const err = await res.json();
            if (err?.error) msg = err.error;
          } catch {}
          throw new Error(msg);
        }
        const data = await res.json();
        // Normalize possible shapes to an array
        const arr = Array.isArray(data) ? data : (Array.isArray(data?.items) ? data.items : (Array.isArray(data?.data) ? data.data : []));
        setItems(arr);
      } catch (e) {
        console.error(e);
        setError((e as Error).message || 'Failed to load history');
      } finally {
        setLoading(false);
      }
    })();
  }, [authLoading, idToken, user, router]);

  if (loading) return <div className="card"><div className="card-body">Loading…</div></div>;

  return (
    <div className="hero">
      <section className="card">
        <div className="card-body">
          <h1 className="mb-4">History</h1>
          {error && <div className="muted">{error}</div>}
          {(!items || items.length === 0) ? (
            <div className="muted">No history yet.</div>
          ) : (
            <ul className="unstyled">
              {items.map((x) => (
                <li key={x.id ?? `${x.qrKeyId}-${x.areaId}-${x.action}-${x.createdAt ?? Math.random()}`}>
                  <span className="muted">{x.areaId || ''}</span> — {x.qrKeyId || x.action || 'entry'}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
