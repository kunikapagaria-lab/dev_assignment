import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { findUser } from './users';

export const SESSION_TTL = 60 * 60 * 12; // seconds

// Fail closed: in production a missing or placeholder secret must stop logins, not fall back to a known key.
function secret() {
  const s = process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === 'production' && (!s || s.startsWith('change-me'))) throw new Error('SESSION_SECRET is not configured');
  return s || 'dev-only-secret';
}
const sign = (v) => crypto.createHmac('sha256', secret()).update(v).digest('base64url');

// Token = userId.expiry.signature. The expiry is inside the signed payload, so a copied token stops working on time.
export function makeToken(userId, now = Date.now()) {
  const body = `${userId}.${Math.floor(now / 1000) + SESSION_TTL}`;
  return `${body}.${sign(body)}`;
}

export function verifyToken(raw, now = Date.now()) {
  const parts = (raw || '').split('.');
  if (parts.length !== 3) return null;
  const [id, exp, sig] = parts;
  const expected = sign(`${id}.${exp}`);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  if (!(Number(exp) > Math.floor(now / 1000))) return null;
  return findUser(id) || null;
}

export async function getSession() {
  return verifyToken((await cookies()).get('session')?.value);
}
