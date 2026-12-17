import { describe, it, expect } from 'vitest';
import { goalsToEvaluate } from '@/lib/goals';

const g = (id, due, status) => ({ id, due_month: `${due}-01`, status });

describe('goalsToEvaluate', () => {
  const goals = [g('a', '2026-12', 'open'), g('b', '2026-12', 'met'), g('c', '2026-11', 'open'), g('d', '2026-11', 'missed'), g('e', '2027-01', 'open')];
  it('includes goals due this month, whatever their status (so they can be edited)', () => {
    expect(goalsToEvaluate(goals, '2026-12').map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
  it('carries over older goals only while unresolved', () => {
    expect(goalsToEvaluate(goals, '2026-12').some((x) => x.id === 'd')).toBe(false);
  });
  it('ignores goals due in the future', () => {
    expect(goalsToEvaluate(goals, '2026-12').some((x) => x.id === 'e')).toBe(false);
  });
});
