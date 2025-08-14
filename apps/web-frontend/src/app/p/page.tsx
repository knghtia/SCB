"use client";
import { useEffect, useState } from 'react';

export default function PPage() {
  const [message, setMessage] = useState('Processing your request…');

  useEffect(() => {
    (async () => {
      try {
        // email sending should be handled server-side; here we only write parcel entry
        const params = new URLSearchParams(window.location.search);
        const email = params.get('e');
        const code = params.get('c');
        const areaID = params.get('a');
        const serID = params.get('s');
        if (!email || !code) {
          setMessage('Missing email or code.');
          return;
        }
        // Lookup recipient uid by email (backend could expose a specific endpoint; for now rely on auth flows)
        const token = localStorage.getItem('idToken');
        await fetch(process.env.NEXT_PUBLIC_API_BASE + '/api/parcels', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            courierId: null,
            createdAt: 'FIREBASE_TIMESTAMP',
            deliveredAt: 'FIREBASE_TIMESTAMP',
            deliveryAddress: null,
            qrKeyId: code,
            recipientId: null, // backend can resolve by token or an admin process can fill later
            retrievedAt: null,
            status: null,
            areaId: areaID ? atob(areaID) : null,
            serialNumber: serID ? atob(serID) : null,
          }),
        });
        setMessage('Request processed.');
      } catch (e) {
        console.error(e);
        setMessage('Failed to process request.');
      }
    })();
  }, []);

  return (
    <div className="hero" style={{ maxWidth: 520 }}>
      <section className="card">
        <div className="card-body">
          <p className="mb-4">{message}</p>
          <a className="btn" href="/">Return to home</a>
        </div>
      </section>
    </div>
  );
}
