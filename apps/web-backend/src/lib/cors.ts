import { NextResponse } from 'next/server';

export function getCorsHeaders() {
  const origin = process.env.CORS_ORIGIN || '*';
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  } as Record<string, string>;
}

export function okWithCors(body: any, init?: ResponseInit) {
  const headers = { ...(init?.headers || {}), ...getCorsHeaders() } as Record<string, string>;
  return NextResponse.json(body, { ...(init || {}), headers });
}

export function optionsPreflight() {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders() });
}
