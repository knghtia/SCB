import { okWithCors, optionsPreflight } from '../../../lib/cors';

export async function GET() {
  return okWithCors({ ok: true, service: 'web-backend' });
}

export async function OPTIONS() {
  return optionsPreflight();
}
