import { NextResponse } from 'next/server';
import { findUser } from '@/lib/users';
import { makeToken, SESSION_TTL } from '@/lib/session';
import { rateLimit, clientIp } from '@/lib/ratelimit';

export async function POST(req) {
  const limit = rateLimit(`login:${clientIp(req)}`, 10, 15 * 60 * 1000);
  if (!limit.ok) return NextResponse.json({ error: 'Too many attempts. Try again in a few minutes.' }, { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } });

  const { username, password } = await req.json().catch(() => ({}));
  const user = findUser(String(username || '').toLowerCase().trim());
  if (!user || user.password !== password) {
    return NextResponse.json({ error: 'Invalid username or password' }, { status: 401 });
  }
  try {
    const res = NextResponse.json({ role: user.role });
    res.cookies.set('session', makeToken(user.id), { httpOnly: true, sameSite: 'lax', path: '/', maxAge: SESSION_TTL, secure: process.env.NODE_ENV === 'production' });
    return res;
  } catch (e) {
    console.error('[login]', e.message);
    return NextResponse.json({ error: 'Sign-in is unavailable: the server is not configured.' }, { status: 500 });
  }
}
