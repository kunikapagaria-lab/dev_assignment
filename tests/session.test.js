import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { makeToken, verifyToken, SESSION_TTL } from '@/lib/session';

beforeEach(() => vi.stubEnv('SESSION_SECRET', 'test-secret-value'));
afterEach(() => vi.unstubAllEnvs());

describe('session tokens', () => {
  it('round-trips a known user', () => {
    expect(verifyToken(makeToken('priya'))?.id).toBe('priya');
    expect(verifyToken(makeToken('manager'))?.role).toBe('manager');
  });
  it('rejects tampered signatures, edited ids and edited expiry', () => {
    const [id, exp, sig] = makeToken('priya').split('.');
    expect(verifyToken(`${id}.${exp}.${sig.slice(0, -2)}xx`)).toBeNull();
    expect(verifyToken(`manager.${exp}.${sig}`)).toBeNull();
    expect(verifyToken(`${id}.${Number(exp) + 99999}.${sig}`)).toBeNull();
  });
  it('rejects malformed or empty tokens', () => {
    for (const t of ['', undefined, 'abc', 'a.b', 'a.b.c.d']) expect(verifyToken(t)).toBeNull();
  });
  it('expires inside the signed payload', () => {
    const issued = Date.now();
    const token = makeToken('priya', issued);
    expect(verifyToken(token, issued + (SESSION_TTL - 60) * 1000)?.id).toBe('priya');
    expect(verifyToken(token, issued + (SESSION_TTL + 60) * 1000)).toBeNull();
  });
  it('rejects tokens signed with a different secret', () => {
    const token = makeToken('priya');
    vi.stubEnv('SESSION_SECRET', 'another-secret');
    expect(verifyToken(token)).toBeNull();
  });
  it('fails closed in production without a real secret', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('SESSION_SECRET', '');
    expect(() => makeToken('priya')).toThrow(/SESSION_SECRET/);
    vi.stubEnv('SESSION_SECRET', 'change-me-to-a-long-random-string');
    expect(() => makeToken('priya')).toThrow(/SESSION_SECRET/);
  });
});
