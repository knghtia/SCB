import { okWithCors, optionsPreflight } from '../../../lib/cors';

export async function POST() {
  return okWithCors({ key: process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY || '' });
}

export async function OPTIONS() {
  return optionsPreflight();
}
