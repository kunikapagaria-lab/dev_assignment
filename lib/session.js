import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { findUser } from './users';

const secret = () => process.env.SESSION_SECRET || 'dev-only-secret';
const sign = (v) => crypto.createHmac('sha256', secret()).update(v).digest('base64url');

export function makeToken(userId) {
  return `${userId}.${sign(userId)}`;
}

export async function getSession() {
  const raw = (await cookies()).get('session')?.value;
  if (!raw) return null;
  const [id, sig] = raw.split('.');
  if (!id || !sig) return null;
  const expected = sign(id);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  return findUser(id) || null;
}
