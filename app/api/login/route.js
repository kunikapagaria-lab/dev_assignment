import { NextResponse } from 'next/server';
import { findUser } from '@/lib/users';
import { makeToken } from '@/lib/session';

export async function POST(req) {
  const { username, password } = await req.json().catch(() => ({}));
  const user = findUser(String(username || '').toLowerCase().trim());
  if (!user || user.password !== password) {
    return NextResponse.json({ error: 'Invalid username or password' }, { status: 401 });
  }
  const res = NextResponse.json({ role: user.role });
  res.cookies.set('session', makeToken(user.id), { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 12, secure: process.env.NODE_ENV === 'production' });
  return res;
}
