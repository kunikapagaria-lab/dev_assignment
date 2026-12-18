import { describe, it, expect } from 'vitest';
import { normalizeQuery, runQuery, resolveEmployee, describeQuery } from '@/lib/ask';

const employees = [
  { id: 'priya', name: 'Priya Sharma' }, { id: 'rahul', name: 'Rahul Verma' },
  { id: 'rohan', name: 'Rohan Das' }, { id: 'meera', name: 'Meera Reddy' }, { id: 'meena', name: 'Meena Iyer' },
];
const r = (id, month, o, a, t) => ({ employee_id: id, month: `${month}-01`, output_quality: o, attendance: a, teamwork: t, comment: 'c' });
const reviews = [
  r('priya', '2026-09', 3, 3, 3), r('priya', '2026-12', 5, 4, 4),
  r('rahul', '2026-09', 4, 4, 4), r('rahul', '2026-12', 4, 4, 4),
  r('rohan', '2026-09', 4, 4, 4), r('rohan', '2026-12', 2, 3, 3),
  r('meera', '2026-12', 4, 4, 4),
];
const goals = [
  { employee_id: 'rohan', title: 'Be on time', due_month: '2026-12-01', status: 'missed', set_in_month: '2026-11-01' },
  { employee_id: 'rahul', title: 'Write notes', due_month: '2026-12-01', status: 'open', set_in_month: '2026-11-01' },
  { employee_id: 'priya', title: 'Old', due_month: '2026-10-01', status: 'missed', set_in_month: '2026-09-01' },
];
const data = { employees, reviews, goals, notes: [{ employee_id: 'meena', noted_on: '2026-12-03' }] };
const ctx = { selectedMonth: '2026-12', now: '2026-12', employees };

describe('resolveEmployee', () => {
  it('matches a full name, a first name or an id', () => {
    expect(resolveEmployee('Priya Sharma', employees).employee.id).toBe('priya');
    expect(resolveEmployee('rahul', employees).employee.id).toBe('rahul');
  });
  it('refuses to guess between two people or when unknown', () => {
    expect(resolveEmployee('me', employees).error).toBeTruthy();
    expect(resolveEmployee('Zed', employees).error).toMatch(/couldn't find/);
    expect(resolveEmployee('', employees).error).toBeTruthy();
  });
});

describe('normalizeQuery', () => {
  it('rejects unknown operations as unsupported and suggests progress when a person is named', () => {
    expect(normalizeQuery({ operation: 'unsupported' }, ctx)).toEqual({ unsupported: true, suggestion: null });
    expect(normalizeQuery({ operation: 'fire_someone' }, ctx).unsupported).toBe(true);
    expect(normalizeQuery({ operation: 'unsupported', employee: 'Rohan' }, ctx).suggestion).toEqual({ operation: 'progress', employeeId: 'rohan' });
  });
  it('defaults to the selected month and rejects future or malformed months', () => {
    expect(normalizeQuery({ operation: 'rank_average' }, ctx).query.month).toBe('2026-12');
    expect(normalizeQuery({ operation: 'rank_average', month: '2027-03' }, ctx).error).toMatch(/future/);
    expect(normalizeQuery({ operation: 'rank_average', month: 'December' }, ctx).error).toMatch(/which month/);
  });
  it('needs two different months to compare and orders them', () => {
    expect(normalizeQuery({ operation: 'change', fromMonth: '2026-12', toMonth: '2026-12' }, ctx).error).toMatch(/different/);
    const q = normalizeQuery({ operation: 'change', fromMonth: '2026-12', toMonth: '2026-09' }, ctx).query;
    expect([q.fromMonth, q.toMonth]).toEqual(['2026-09', '2026-12']);
  });
  it('requires a known dimension for dimension rankings and caps the limit', () => {
    expect(normalizeQuery({ operation: 'rank_dimension', dimension: 'speed' }, ctx).error).toBeTruthy();
    expect(normalizeQuery({ operation: 'rank_average', limit: 500 }, ctx).query.limit).toBe(20);
  });
  it('checks the employee for progress', () => {
    expect(normalizeQuery({ operation: 'progress', employee: 'Nobody' }, ctx).error).toMatch(/couldn't find/);
    expect(normalizeQuery({ operation: 'progress', employeeId: 'priya' }, ctx).query.employeeId).toBe('priya');
  });
});

describe('runQuery', () => {
  const run = (raw) => runQuery(normalizeQuery(raw, ctx).query, data);

  it('ranks the highest average and states the coverage', () => {
    const out = run({ operation: 'rank_average', order: 'highest', limit: 2 });
    expect(out.rows[0]).toMatchObject({ name: 'Priya Sharma', value: '4.3' });
    expect(out.coverage).toBe('Based on 4 of 5 reviews for December 2026.');
    expect(out.footnote).toContain('1 person not reviewed yet');
  });
  it('keeps ties together instead of cutting between equal scores', () => {
    const out = run({ operation: 'rank_average', order: 'highest', limit: 2 }); // rahul and meera tie at 4.0, behind priya
    expect(out.rows.map((x) => x.name)).toEqual(['Priya Sharma', 'Meera Reddy', 'Rahul Verma']);
    expect(out.footnote).toContain('Showing 3, because 1 more is tied with the last place.');
  });
  it('ranks one dimension', () => {
    const out = run({ operation: 'rank_dimension', dimension: 'output_quality', order: 'lowest', limit: 1 });
    expect(out.rows[0]).toMatchObject({ name: 'Rohan Das', value: '2' });
  });
  it('finds the biggest improvement among people reviewed in both months, and lists who is left out', () => {
    const out = run({ operation: 'change', fromMonth: '2026-09', toMonth: '2026-12', direction: 'improved' });
    expect(out.rows).toEqual([{ employeeId: 'priya', name: 'Priya Sharma', value: '3.0 → 4.3', detail: '+1.3' }]);
    expect(out.coverage).toBe('Based on 3 employees reviewed in both September 2026 and December 2026.');
    expect(out.footnote).toContain('Meera Reddy');
  });
  it('finds the biggest decline', () => {
    const out = run({ operation: 'change', fromMonth: '2026-09', toMonth: '2026-12', direction: 'declined' });
    expect(out.rows[0]).toMatchObject({ name: 'Rohan Das', detail: '−1.3' });
  });
  it('lists goals missed that were due in the month only', () => {
    const out = run({ operation: 'missed_goals' });
    expect(out.rows).toEqual([{ employeeId: 'rohan', name: 'Rohan Das', value: '1 goal', detail: 'Be on time' }]);
    expect(out.coverage).toBe('2 goals due in December 2026; 1 judged, 1 missed.');
    expect(out.footnote).toContain('1 goal still open');
  });
  it('orders missed goals by number, so 10 ranks above 2', () => {
    const many = [...Array.from({ length: 10 }, (_, i) => ({ employee_id: 'rahul', title: 'g' + i, due_month: '2026-12-01', status: 'missed', set_in_month: '2026-11-01' })),
      ...Array.from({ length: 2 }, (_, i) => ({ employee_id: 'priya', title: 'p' + i, due_month: '2026-12-01', status: 'missed', set_in_month: '2026-11-01' }))];
    const out = runQuery({ operation: 'missed_goals', month: '2026-12' }, { ...data, goals: many });
    expect(out.rows.map((x) => x.name)).toEqual(['Rahul Verma', 'Priya Sharma']);
  });
  it('lists who has not been reviewed, with their note counts', () => {
    const out = run({ operation: 'not_reviewed' });
    expect(out.rows).toEqual([{ employeeId: 'meena', name: 'Meena Iyer', value: '1 note', detail: '' }]);
  });
  it('shows one person\'s progress in date order', () => {
    const out = runQuery(normalizeQuery({ operation: 'progress', employee: 'Rohan' }, ctx).query, data);
    expect(out.rows.map((x) => x.name)).toEqual(['September 2026', 'December 2026']);
    expect(out.footnote).toContain('4.0 → 2.7');
  });
  it('flags attention from the checks, using month names', () => {
    const out = run({ operation: 'attention' });
    expect(out.rows[0]).toMatchObject({ name: 'Rohan Das', value: 'Needs attention' });
    expect(out.rows[0].detail).toContain('Output quality dropped sharply: 4 in September 2026, then 2 in December 2026.');
  });
  it('describes what was understood', () => {
    expect(describeQuery({ operation: 'change', fromMonth: '2026-09', toMonth: '2026-12', direction: 'improved' })).toBe('Biggest improvement · September 2026 → December 2026');
  });
});
