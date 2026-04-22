import { NextResponse } from 'next/server';

/**
 * Mock /attendance/clock-in (ATTENDANCE-DESIGN §9). Phase 3 replaces this with
 * the Hono Worker route that:
 *   1. verifies QR signature + exp
 *   2. matches POS public IP to employee's cf-connecting-ip
 *   3. evaluates GPS distance to `stores.lat/lng`
 *   4. writes to D1 `attendance` with full signals_json
 *   5. sets/rotates the `att-bound` cookie
 *
 * The mock always returns 200 + flagged=false so /m/clock renders the happy
 * path end-to-end. We do log the signals server-side so dev can trace them.
 *
 * NOTE — we run Next's default node runtime for this route because the mock
 * doesn't need edge; the real worker in C-B1 will be Hono-on-Workers.
 */

export const dynamic = 'force-dynamic';

interface ClockInBody {
  qr?: string;
  deviceFp?: string;
  deviceInfo?: Record<string, unknown>;
  gps?: { lat: number; lng: number; accuracy: number } | null;
  type?: 'in' | 'out';
}

export async function POST(request: Request) {
  let body: ClockInBody = {};
  try {
    body = (await request.json()) as ClockInBody;
  } catch {
    return NextResponse.json({ ok: false, error: 'bad_json' }, { status: 400 });
  }

  const ipMatch = Math.random() > 0.12; // mock ~88% hit
  const gpsNear = body.gps !== null && body.gps !== undefined;
  const flagged = !(ipMatch && gpsNear);
  const confidence = flagged ? 45 : 90;

  const signals = {
    ip: ipMatch,
    gps: gpsNear,
    deviceFp: Boolean(body.deviceFp),
    cookie: Boolean(request.headers.get('cookie')?.includes('att-bound')),
    ua: Boolean(request.headers.get('user-agent'))
  };

  // eslint-disable-next-line no-console -- mock trace; server-only log
  console.log('[mock clock-in]', {
    deviceFp: body.deviceFp?.slice(0, 8),
    gps: body.gps ?? 'none',
    signals,
    flagged,
    confidence
  });

  return NextResponse.json({
    ok: true,
    flagged,
    confidence,
    type: body.type ?? 'in',
    signals
  });
}

export async function GET() {
  return NextResponse.json({ ok: true, hint: 'POST to clock in' });
}
