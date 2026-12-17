import { describe, it, expect } from 'vitest';
import { computeSignals, fallbackAttention } from '@/lib/radar';

const emp = [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Bob' }];
const r = (id, month, o, at, t, comment = 'c') => ({ employee_id: id, month: `${month}-01`, output_quality: o, attendance: at, teamwork: t, comment });

describe('computeSignals', () => {
  const reviews = [
    r('a', '2026-09', 4, 4, 4), r('a', '2026-10', 4, 4, 3), r('a', '2026-11', 4, 4, 2),
    r('b', '2026-08', 3, 3, 3), r('b', '2026-09', 3, 3, 3), r('b', '2026-10', 3, 3, 3), r('b', '2026-11', 3, 3, 3),
  ];
  const notes = [{ employee_id: 'a', noted_on: '2026-12-02' }, { employee_id: 'a', noted_on: '2026-11-30' }];
  const goals = [{ employee_id: 'a', status: 'missed' }, { employee_id: 'a', status: 'open' }, { employee_id: 'b', status: 'met' }];
  const { people, scoreDistribution, totalReviews } = computeSignals(emp, reviews, notes, goals, '2026-12');
  const a = people.find((p) => p.id === 'a'), b = people.find((p) => p.id === 'b');

  it('detects a steady decline', () => expect(a.decliningDimensions).toEqual(['teamwork']));
  it('detects identical scores across four reviews as a stall', () => {
    expect(b.allScoresIdenticalLast4Reviews).toBe(true);
    expect(a.allScoresIdenticalLast4Reviews).toBe(false);
  });
  it('measures the gap since the last review', () => expect(a.monthsSinceReview).toBe(1));
  it('counts only this month\'s notes', () => expect(a.notesThisMonth).toBe(1));
  it('counts goals by status', () => expect(a.goals).toEqual({ open: 1, met: 0, missed: 1, partly: 0 }));
  it('summarises the score distribution', () => {
    expect(totalReviews).toBe(7);
    expect(scoreDistribution.teamwork[3]).toBe(5);
  });
});


describe('fallbackAttention', () => {
  it('ranks declines first and uses only code-computed facts', () => {
    const sig = computeSignals(emp, [
      r('a', '2026-09', 4, 4, 4), r('a', '2026-10', 4, 4, 3), r('a', '2026-11', 4, 4, 2),
      r('b', '2026-05', 3, 3, 3),
    ], [], [{ employee_id: 'b', status: 'missed' }], '2026-11');
    const list = fallbackAttention(sig);
    expect(list[0]).toMatchObject({ employeeId: 'a', severity: 'high' });
    expect(list[0].insight).toContain('Teamwork (4 → 3 → 2)');
    expect(list.some((x) => x.employeeId === 'b' && /months ago/.test(x.insight))).toBe(true);
  });
});
