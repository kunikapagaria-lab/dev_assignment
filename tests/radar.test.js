import { describe, it, expect } from 'vitest';
import { computeSignals, buildClaims, fallbackAttention } from '@/lib/radar';

const emp = [{ id: 'a', name: 'Ann Lee' }, { id: 'b', name: 'Bob Roy' }];
const r = (id, month, o, at, t) => ({ employee_id: id, month: `${month}-01`, output_quality: o, attendance: at, teamwork: t, comment: 'c' });
const g = (id, set, due, status) => ({ employee_id: id, set_in_month: `${set}-01`, due_month: `${due}-01`, status });

describe('computeSignals', () => {
  const reviews = [
    r('a', '2026-09', 4, 4, 4), r('a', '2026-10', 4, 4, 3), r('a', '2026-11', 4, 4, 2),
    r('b', '2026-08', 3, 3, 3), r('b', '2026-09', 3, 3, 3), r('b', '2026-10', 3, 3, 3), r('b', '2026-11', 3, 3, 3),
  ];
  const notes = [{ employee_id: 'a', noted_on: '2026-12-02' }, { employee_id: 'a', noted_on: '2026-11-30' }];
  const goals = [g('a', '2026-10', '2026-11', 'missed'), g('a', '2026-11', '2026-12', 'open'), g('b', '2026-10', '2026-11', 'met')];
  const sig = computeSignals(emp, reviews, notes, goals, '2026-12');
  const a = sig.people.find((p) => p.id === 'a'), b = sig.people.find((p) => p.id === 'b');

  it('detects a steady decline with the month of every score', () => {
    expect(a.declines).toHaveLength(1);
    expect(a.declines[0]).toMatchObject({ dim: 'teamwork', kind: 'steady' });
    expect(a.declines[0].points.map((p) => p.month)).toEqual(['2026-09', '2026-10', '2026-11']);
  });
  it('detects identical scores across four reviews as a stall', () => {
    expect(b.stalled).toEqual({ from: '2026-08', to: '2026-11' });
    expect(a.stalled).toBeNull();
  });
  it('says plainly that nobody was reviewed in the selected month', () => {
    expect(a.reviewedInSelectedMonth).toBe(false);
    expect(a.latestReviewMonth).toBe('2026-11');
    expect(a.monthsSinceReview).toBe(1);
  });
  it("counts only the selected month's notes", () => expect(a.notesInSelectedMonth).toBe(1));
  it('counts goals as they stood that month: a goal not yet due is still open', () => {
    expect(a.goals).toEqual({ open: 1, met: 0, partly: 0, missed: 1 });
    const earlier = computeSignals(emp, reviews, notes, goals, '2026-10').people.find((p) => p.id === 'a');
    expect(earlier.goals).toEqual({ open: 1, met: 0, partly: 0, missed: 0 }); // the November outcome does not leak back
  });
  it('labels the score distribution with readable names, not field names', () => {
    expect(sig.totalReviews).toBe(7);
    expect(sig.scoreDistribution['Teamwork'][3]).toBe(5);
    expect(JSON.stringify(sig.scoreDistribution)).not.toContain('output_quality');
  });
  it('does not call a drop across a missing month a steady decline', () => {
    const gappy = [r('a', '2026-06', 4, 4, 4), r('a', '2026-08', 4, 4, 3), r('a', '2026-11', 4, 4, 2)];
    expect(computeSignals(emp, gappy, [], [], '2026-11').people[0].declines).toEqual([]);
  });
  it('ignores reviews after the selected month', () => {
    expect(computeSignals(emp, reviews, notes, goals, '2026-10').people.find((p) => p.id === 'a').latestReviewMonth).toBe('2026-10');
  });
});

describe('buildClaims', () => {
  const sig = computeSignals(emp, [
    r('a', '2026-09', 4, 4, 4), r('a', '2026-10', 4, 4, 3), r('a', '2026-11', 4, 4, 2),
    r('b', '2026-05', 3, 3, 3),
  ], [], [g('b', '2026-04', '2026-05', 'missed')], '2026-12');
  const claims = buildClaims(sig);

  it('ranks declines first', () => expect(claims[0]).toMatchObject({ id: 'a:decline', severity: 'high' }));
  it('names the month of each score and uses labels, never field names', () => {
    expect(claims[0].fact).toContain('Teamwork has fallen at each of the last three reviews: 4 in September 2026, then 3 in October 2026, then 2 in November 2026.');
    expect(claims.some((c) => c.fact.includes('output_quality'))).toBe(false);
  });
  it('states when the person has no review in the selected month', () => {
    expect(claims[0].fact).toContain('no review for December 2026 yet');
  });
  it('reports a long gap with both months', () => {
    expect(claims.find((c) => c.id === 'b:gap').fact).toContain('Last reviewed in May 2026, 7 months before December 2026.');
  });
});

describe('fallbackAttention', () => {
  it('returns the same claims with default actions, no model involved', () => {
    const sig = computeSignals(emp, [r('a', '2026-09', 4, 4, 4), r('a', '2026-10', 4, 4, 3), r('a', '2026-11', 4, 4, 2)], [], [], '2026-11');
    const [first] = fallbackAttention(sig);
    expect(first).toMatchObject({ employeeId: 'a', severity: 'high' });
    expect(first.insight).toContain('Teamwork');
    expect(first.action).toBeTruthy();
  });
});
