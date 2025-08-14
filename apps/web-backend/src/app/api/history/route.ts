import { NextResponse } from 'next/server';
import { requireUser } from '../../../lib/auth';
import { getFirestore } from '../../../lib/firebase-admin';
import { okWithCors, optionsPreflight } from '../../../lib/cors';
import { HistoryEntrySchema } from '../../../lib/schemas';

export async function GET(req: Request) {
  try {
    // @ts-ignore
    const { uid } = await requireUser(req as any);
    const db = getFirestore();
    const col = db.collection('parcels');
    let docs;
    try {
      // Preferred: server-side order
      const snap = await col.where('recipientId', '==', uid).orderBy('deliveredAt', 'desc').get();
      docs = snap.docs;
    } catch (err: any) {
      const msg = String(err?.message || '');
      const code = (err?.code || err?.errorInfo?.code || '').toString().toLowerCase();
      const needsIndex = code.includes('failed-precondition') || msg.includes('FAILED_PRECONDITION') || msg.includes('requires an index');
      if (!needsIndex) throw err;
      // Fallback: fetch without order and sort in-memory (avoids composite index requirement for dev)
      const snap = await col.where('recipientId', '==', uid).get();
      docs = snap.docs.sort((a, b) => {
        const av = (a.data() as any)?.deliveredAt as any;
        const bv = (b.data() as any)?.deliveredAt as any;
        const toMs = (v: any) => (v && typeof v.toMillis === 'function') ? v.toMillis() : (v ? new Date(v as any).valueOf() : 0);
        return toMs(bv) - toMs(av);
      });
    }
    const data = docs.map(d => ({ id: d.id, ...d.data() }));
    return okWithCors(data);
  } catch (e: any) {
    // Only treat auth failures as 401; otherwise 400
    const msg = String(e?.message || 'Unknown error');
    const isAuth = msg.toLowerCase().includes('authorization') || msg.toLowerCase().includes('auth');
    return okWithCors({ error: msg }, { status: isAuth ? 401 : 400 });
  }
}

export async function POST(req: Request) {
  try {
    // @ts-ignore
    const { uid } = await requireUser(req as any);
    const body = await req.json();
    const parsed = HistoryEntrySchema.safeParse(body);
    if (!parsed.success) {
      return okWithCors({ error: 'Validation failed', details: parsed.error.flatten() }, { status: 400 });
    }
    const db = getFirestore();
    // Write to top-level parcels as unified history
    await db.collection('parcels').add({
      ...parsed.data,
      recipientId: uid,
      date: (await import('firebase-admin')).default.firestore.FieldValue.serverTimestamp(),
    });
    return okWithCors({ success: true });
  } catch (e: any) {
    return okWithCors({ error: e.message }, { status: 400 });
  }
}

export async function OPTIONS() {
  return optionsPreflight();
}
