import { goalsToEvaluate, STATUSES } from './goals';
import { currentMonth } from './dates';

export const DIM_KEYS = ['output_quality', 'attendance', 'teamwork'];
export const LIMITS = { comment: 2000, note: 500, goalTitle: 160, goalMeasure: 300, evidence: 400, maxGoals: 3 };
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

const bad = (error) => ({ error });
const ok = (value) => ({ value });

export function checkMonth(month, now = currentMonth()) {
  if (!MONTH_RE.test(month || '')) return 'Month must be YYYY-MM.';
  if (month > now) return "Can't use a future month.";
  return null;
}

// Validates a review submission. Returns { error } with a message the manager can act on, or { value }.
// Nothing is trimmed or dropped silently: too-long text and half-filled goals are rejected.
export function validateReview(b, { goals = [], now = currentMonth() } = {}) {
  const monthError = checkMonth(b.month, now);
  if (monthError) return bad(monthError);

  const scores = {};
  for (const k of DIM_KEYS) {
    if (!Number.isInteger(b[k]) || b[k] < 1 || b[k] > 5) return bad('All three scores must be whole numbers from 1 to 5.');
    scores[k] = b[k];
  }

  const comment = String(b.comment ?? '').trim();
  if (!comment) return bad('A written comment is required.');
  if (comment.length > LIMITS.comment) return bad(`The comment is ${comment.length} characters; the limit is ${LIMITS.comment}. Please shorten it.`);

  const rows = Array.isArray(b.new_goals) ? b.new_goals : [];
  const newGoals = [];
  for (const [i, g] of rows.entries()) {
    const title = String(g?.title ?? '').trim();
    const measure = String(g?.measure ?? '').trim();
    if (!title && !measure) continue; // a completely blank row is not a goal
    if (!title || !measure) return bad(`Goal ${i + 1} needs both a title and how it is measured.`);
    if (title.length > LIMITS.goalTitle) return bad(`Goal ${i + 1}: the title is over ${LIMITS.goalTitle} characters.`);
    if (measure.length > LIMITS.goalMeasure) return bad(`Goal ${i + 1}: the measure is over ${LIMITS.goalMeasure} characters.`);
    if (!DIM_KEYS.includes(g.dimension)) return bad(`Goal ${i + 1} needs a valid area.`);
    newGoals.push({ title, measure, dimension: g.dimension });
  }
  if (newGoals.length > LIMITS.maxGoals) return bad(`At most ${LIMITS.maxGoals} goals per review.`);

  const due = new Set(goalsToEvaluate(goals, b.month).map((g) => g.id));
  const goalUpdates = [];
  for (const u of Array.isArray(b.goal_updates) ? b.goal_updates : []) {
    if (!due.has(u?.id)) return bad("One of the goal outcomes refers to a goal that isn't due for review this month.");
    if (!STATUSES.includes(u.status)) return bad('A goal outcome has an invalid status.');
    const evidence = String(u.evidence ?? '').trim();
    if (evidence.length > LIMITS.evidence) return bad(`Goal evidence is limited to ${LIMITS.evidence} characters.`);
    goalUpdates.push({ id: u.id, status: u.status, evidence });
  }

  return ok({ month: b.month, scores, comment, newGoals, goalUpdates });
}

export function validateNote(b, now = currentMonth()) {
  const monthError = checkMonth(b.month, now);
  if (monthError) return bad(monthError);
  const note = String(b.note ?? '').trim();
  if (!note) return bad('The note is empty.');
  if (note.length > LIMITS.note) return bad(`Notes are limited to ${LIMITS.note} characters.`);
  return ok({ month: b.month, note });
}
