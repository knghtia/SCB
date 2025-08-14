import { NextResponse } from 'next/server';
import { requireUser } from '../../../lib/auth';
import { getFirestore } from '../../../lib/firebase-admin';
import { okWithCors, optionsPreflight } from '../../../lib/cors';
import { ParcelCreateSchema } from '../../../lib/schemas';

export async function POST(req: Request) {
  try {
    // @ts-ignore
    await requireUser(req as any); // Require auth; optionally enforce roles
    const body = await req.json();
    const parsed = ParcelCreateSchema.safeParse(body);
    if (!parsed.success) {
      return okWithCors({ error: 'Validation failed', details: parsed.error.flatten() }, { status: 400 });
    }
    const db = getFirestore();
    const { courierId, createdAt, deliveredAt, deliveryAddress, qrKeyId, recipientId, retrievedAt, status, areaId, serialNumber } = parsed.data;
    await db.collection('parcels').add({
      courierId: courierId ?? null,
      createdAt: createdAt === 'FIREBASE_TIMESTAMP' ? (await import('firebase-admin')).default.firestore.FieldValue.serverTimestamp() : createdAt ?? null,
      deliveredAt: deliveredAt === 'FIREBASE_TIMESTAMP' ? (await import('firebase-admin')).default.firestore.FieldValue.serverTimestamp() : deliveredAt ?? null,
      deliveryAddress: deliveryAddress ?? null,
      qrKeyId: qrKeyId ?? null,
      recipientId: recipientId ?? null,
      retrievedAt: retrievedAt ?? null,
      status: status ?? null,
      areaId: areaId ?? null,
      serialNumber: serialNumber ?? null,
    });
    return okWithCors({ success: true });
  } catch (e: any) {
    return okWithCors({ error: e.message }, { status: 400 });
  }
}

export async function OPTIONS() {
  return optionsPreflight();
}
