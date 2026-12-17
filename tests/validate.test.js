import { describe, it, expect } from 'vitest';
import { validateReview, validateNote, checkMonth, LIMITS } from '@/lib/validate';

const NOW = '2026-12';
const base = { month: '2026-12', output_quality: 4, attendance: 3, teamwork: 5, comment: 'Good month.' };
const due = [{ id: 'g1', due_month: '2026-12-01', status: 'open' }];
const run = (over = {}, goals = due) => validateReview({ ...base, ...over }, { goals, now: NOW });

describe('validateReview', () => {
  it('accepts a valid review and trims the comment', () => {
    expect(run({ comment: '  Good month.  ' }).value.comment).toBe('Good month.');
  });
  it('rejects future months', () => expect(run({ month: '2027-01' }).error).toMatch(/future/i));
  it('rejects bad month formats', () => expect(run({ month: '2026-13' }).error).toMatch(/YYYY-MM/));
  it.each([0, 6, 3.5, '4', null])('rejects score %s', (v) => expect(run({ teamwork: v }).error).toMatch(/1 to 5/));
  it('requires a comment', () => expect(run({ comment: '   ' }).error).toMatch(/comment is required/i));
  it('rejects, not truncates, an over-long comment', () => {
    expect(run({ comment: 'x'.repeat(LIMITS.comment + 1) }).error).toMatch(/limit is 2000/);
  });
  it('ignores a completely blank goal row but rejects a half-filled one', () => {
    expect(run({ new_goals: [{ title: '', measure: '', dimension: 'teamwork' }] }).value.newGoals).toEqual([]);
    expect(run({ new_goals: [{ title: 'Only a title', measure: '', dimension: 'teamwork' }] }).error).toMatch(/Goal 1/);
  });
  it('rejects an unknown goal area and more than three goals', () => {
    expect(run({ new_goals: [{ title: 't', measure: 'm', dimension: 'speed' }] }).error).toMatch(/valid area/);
    const four = Array.from({ length: 4 }, () => ({ title: 't', measure: 'm', dimension: 'teamwork' }));
    expect(run({ new_goals: four }).error).toMatch(/At most 3/);
  });
  it('only lets outcomes be set on goals that are due', () => {
    expect(run({ goal_updates: [{ id: 'g1', status: 'met', evidence: '' }] }).value.goalUpdates).toHaveLength(1);
    expect(run({ goal_updates: [{ id: 'other', status: 'met' }] }).error).toMatch(/isn't due/);
    expect(run({ goal_updates: [{ id: 'g1', status: 'great' }] }).error).toMatch(/invalid status/);
    expect(run({ goal_updates: [{ id: 'g1', status: 'met', evidence: 'x'.repeat(401) }] }).error).toMatch(/limited to 400/);
  });
});

describe('validateNote / checkMonth', () => {
  it('accepts and trims a note', () => expect(validateNote({ month: '2026-12', note: ' hi ' }, NOW).value.note).toBe('hi'));
  it('rejects empty, over-long and future notes', () => {
    expect(validateNote({ month: '2026-12', note: ' ' }, NOW).error).toMatch(/empty/);
    expect(validateNote({ month: '2026-12', note: 'x'.repeat(501) }, NOW).error).toMatch(/limited to 500/);
    expect(validateNote({ month: '2027-02', note: 'x' }, NOW).error).toMatch(/future/);
  });
  it('checks months', () => {
    expect(checkMonth('2026-12', NOW)).toBeNull();
    expect(checkMonth(undefined, NOW)).toMatch(/YYYY-MM/);
  });
});
