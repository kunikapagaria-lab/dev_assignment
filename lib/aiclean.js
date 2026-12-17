import { STATUSES } from './goals';
import { DIM_KEYS, LIMITS } from './validate';

// Model output is checked before the manager ever sees it.

// One update per goal that is actually due, a valid status, evidence within the limit.
export function cleanUpdates(list, due) {
  const seen = new Set();
  const out = [];
  for (const u of Array.isArray(list) ? list : []) {
    if (!due.some((g) => g.id === u?.id) || seen.has(u.id) || !STATUSES.includes(u.status)) continue;
    const evidence = String(u.evidence || '').trim();
    if (evidence.length > LIMITS.evidence) continue;
    seen.add(u.id);
    out.push({ id: u.id, status: u.status, evidence });
  }
  return out;
}

// At most three goals, each with a title, a measure, a known area and lengths within the limits.
export function cleanNewGoals(list) {
  return (Array.isArray(list) ? list : [])
    .map((g) => ({ title: String(g?.title || '').trim(), measure: String(g?.measure || '').trim(), dimension: g?.dimension }))
    .filter((g) => g.title && g.measure && g.title.length <= LIMITS.goalTitle && g.measure.length <= LIMITS.goalMeasure && DIM_KEYS.includes(g.dimension))
    .slice(0, LIMITS.maxGoals);
}
