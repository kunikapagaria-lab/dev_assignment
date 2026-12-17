import { describe, it, expect } from 'vitest';
import { trendFlags } from '@/lib/trend';

// newest first
const history = [
  { month: '2026-11-01', output_quality: 5, attendance: 4, teamwork: 2 },
  { month: '2026-10-01', output_quality: 5, attendance: 4, teamwork: 3 },
  { month: '2026-09-01', output_quality: 5, attendance: 4, teamwork: 4 },
  { month: '2026-08-01', output_quality: 5, attendance: 4, teamwork: 4 },
];
const s = (output_quality, attendance, teamwork) => ({ output_quality, attendance, teamwork });

describe('trendFlags', () => {
  it('flags nothing without history', () => expect(trendFlags(s(3, 3, 3), [])).toEqual([]));
  it('flags nothing when a low score simply stays put (no invented baseline)', () => {
    expect(trendFlags(s(5, 4, 2), history)).toEqual([]);
  });
  it('names the months of a consecutive decline', () => {
    const [f] = trendFlags(s(5, 4, 1), history);
    expect(f.type).toBe('trend');
    expect(f.message).toContain('fallen 3 reviews in a row');
    expect(f.message).toContain('4 → 3 → 2 → 1');
    expect(f.message).toContain('September 2026');
  });
  it('names the comparison month for a sharp one-step drop', () => {
    const [f] = trendFlags(s(5, 2, 2), history);
    expect(f.message).toBe('Attendance is 2, compared with 4 in November 2026: a drop of 2.');
  });
  it('also reports a sharp rise', () => {
    const [f] = trendFlags(s(5, 4, 4), history);
    expect(f.message).toContain('a rise of 2');
  });
});

describe('trendFlags with a missing score', () => {
  it('skips a dimension that has no score and still flags the others', () => {
    const flags = trendFlags({ output_quality: 5, attendance: null, teamwork: 1 }, history);
    expect(flags).toHaveLength(1);
    expect(flags[0].message).toContain('Teamwork');
  });
});
