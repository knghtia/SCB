import { NextResponse } from 'next/server';
import { requireUser } from '../../../lib/auth';
import { getFirestore } from '../../../lib/firebase-admin';
import { okWithCors, optionsPreflight } from '../../../lib/cors';
import { ProfileUpdateSchema } from '../../../lib/schemas';

export async function GET(req: Request) {
  try {
    // @ts-ignore NextRequest type not available here
    const { uid } = await requireUser(req as any);
    const db = getFirestore();
    const doc = await db.collection('users').doc(uid).get();
    const data = doc.exists ? doc.data() : {};
  return okWithCors({ uid, ...data });
  } catch (e: any) {
  return okWithCors({ error: e.message }, { status: 401 });
  }
}

export async function POST(req: Request) {
  try {
    // @ts-ignore NextRequest type not available here
    const { uid } = await requireUser(req as any);
    const body = await req.json();
    const parsed = ProfileUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return okWithCors({ error: 'Validation failed', details: parsed.error.flatten() }, { status: 400 });
    }
    const db = getFirestore();
    await db.collection('users').doc(uid).set({
      ...parsed.data,
      updatedAt: (await import('firebase-admin')).default.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
    return okWithCors({ success: true });
  } catch (e: any) {
    return okWithCors({ error: e.message }, { status: 400 });
  }
}

export async function OPTIONS() {
  return optionsPreflight();
}
