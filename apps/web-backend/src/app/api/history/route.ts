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
    // Option A: derive from top-level parcels by recipientId
    const snap = await db.collection('parcels').where('recipientId', '==', uid).orderBy('deliveredAt', 'desc').get();
    const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  return okWithCors(data);
  } catch (e: any) {
  return okWithCors({ error: e.message }, { status: 401 });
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
