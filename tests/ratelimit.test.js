import { describe, it, expect } from 'vitest';
import { rateLimit } from '@/lib/ratelimit';

describe('rateLimit', () => {
  it('allows up to the limit, then blocks with a retry hint', () => {
    const t = 1_000_000;
    for (let i = 0; i < 3; i++) expect(rateLimit('k1', 3, 60_000, t + i).ok).toBe(true);
    const blocked = rateLimit('k1', 3, 60_000, t + 10);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfter).toBeGreaterThan(0);
  });
  it('frees up once the window has passed', () => {
    const t = 5_000_000;
    rateLimit('k2', 1, 1000, t);
    expect(rateLimit('k2', 1, 1000, t + 500).ok).toBe(false);
    expect(rateLimit('k2', 1, 1000, t + 1500).ok).toBe(true);
  });
  it('counts keys separately', () => {
    rateLimit('a', 1, 1000, 1);
    expect(rateLimit('b', 1, 1000, 2).ok).toBe(true);
  });
});
