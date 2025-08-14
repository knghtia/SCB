import { NextRequest } from 'next/server';
import { getAuth } from './firebase-admin';

export type Authed = { uid: string };

export async function requireUser(req: NextRequest): Promise<Authed> {
  const header = req.headers.get('authorization') || req.headers.get('Authorization');
  if (!header || !header.toLowerCase().startsWith('bearer ')) {
    throw new Error('Missing Authorization header');
  }
  const token = header.split(' ')[1];
  const decoded = await getAuth().verifyIdToken(token);
  return { uid: decoded.uid };
}
