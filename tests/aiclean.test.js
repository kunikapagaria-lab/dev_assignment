import { describe, it, expect } from 'vitest';
import { cleanUpdates, cleanNewGoals } from '@/lib/aiclean';

const due = [{ id: 'g1' }, { id: 'g2' }];

describe('cleanUpdates', () => {
  it('keeps one update per due goal and drops unknown ids, repeats and bad statuses', () => {
    const out = cleanUpdates([
      { id: 'g1', status: 'met', evidence: ' done ' },
      { id: 'g1', status: 'missed', evidence: 'duplicate' },
      { id: 'zzz', status: 'met', evidence: '' },
      { id: 'g2', status: 'great', evidence: '' },
    ], due);
    expect(out).toEqual([{ id: 'g1', status: 'met', evidence: 'done' }]);
  });
  it('drops an update whose evidence is over the limit instead of cutting it', () => {
    expect(cleanUpdates([{ id: 'g1', status: 'met', evidence: 'x'.repeat(401) }], due)).toEqual([]);
  });
  it('copes with junk', () => {
    expect(cleanUpdates(null, due)).toEqual([]);
    expect(cleanUpdates([null, 5, {}], due)).toEqual([]);
  });
});

describe('cleanNewGoals', () => {
  const ok = { title: 'Write handoff notes', measure: '90% of tickets', dimension: 'teamwork' };
  it('keeps valid goals, caps at three', () => {
    expect(cleanNewGoals([ok, ok, ok, ok])).toHaveLength(3);
  });
  it('drops goals with missing fields, unknown areas or over-long text', () => {
    expect(cleanNewGoals([{ ...ok, title: '' }, { ...ok, dimension: 'speed' }, { ...ok, measure: 'm'.repeat(301) }, { ...ok, title: 't'.repeat(161) }])).toEqual([]);
  });
});
