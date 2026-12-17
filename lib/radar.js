import { monthsBetween } from './dates';

const DIMS = ['output_quality', 'attendance', 'teamwork'];

// Deterministic signals per employee. Numbers are computed here, not by the model,
// so the AI only has to interpret and prioritise.
export function computeSignals(employees, reviews, notes, goals, nowMonth) {
  const dist = Object.fromEntries(DIMS.map((d) => [d, { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }]));
  reviews.forEach((r) => DIMS.forEach((d) => dist[d][r[d]]++));

  const people = employees.map((e) => {
    const rs = reviews.filter((r) => r.employee_id === e.id).sort((a, b) => b.month.localeCompare(a.month));
    const last3 = rs.slice(0, 3).reverse(); // oldest -> newest
    const trend = Object.fromEntries(DIMS.map((d) => [d, last3.map((r) => r[d])]));
    const declining = DIMS.filter((d) => {
      const t = trend[d];
      const steady = t.length >= 3 && t[0] > t[1] && t[1] > t[2];
      const sharp = rs.length >= 2 && rs[1][d] - rs[0][d] >= 2;
      return steady || sharp;
    });
    const stalled = rs.length >= 4 && DIMS.every((d) => rs.slice(0, 4).every((r) => r[d] === rs[0][d]));
    const myGoals = goals.filter((g) => g.employee_id === e.id);
    return {
      id: e.id,
      name: e.name,
      reviews: rs.length,
      lastReviewed: rs[0]?.month.slice(0, 7) ?? null,
      monthsSinceReview: rs[0] ? monthsBetween(rs[0].month.slice(0, 7), nowMonth) : null,
      latest: rs[0] ? Object.fromEntries(DIMS.map((d) => [d, rs[0][d]])) : null,
      lastThreeScoresOldestToNewest: trend,
      decliningDimensions: declining,
      allScoresIdenticalLast4Reviews: stalled,
      notesThisMonth: notes.filter((n) => n.employee_id === e.id && n.noted_on.slice(0, 7) === nowMonth).length,
      goals: { open: myGoals.filter((g) => g.status === 'open').length, met: myGoals.filter((g) => g.status === 'met').length, missed: myGoals.filter((g) => g.status === 'missed').length, partly: myGoals.filter((g) => g.status === 'partly').length },
      latestComment: rs[0]?.comment ?? null,
    };
  });
  return { people, scoreDistribution: dist, totalReviews: reviews.length };
}

const LABEL = { output_quality: 'Output quality', attendance: 'Attendance', teamwork: 'Teamwork' };

// Rules-only version of the attention list. Used when the AI is unavailable, so the
// page still tells the manager who needs a conversation. Same inputs, no model.
export function fallbackAttention(signals) {
  const items = [];
  for (const p of signals.people) {
    if (!p.latest) continue;
    if (p.decliningDimensions.length) {
      const dims = p.decliningDimensions.map((d) => `${LABEL[d]} (${p.lastThreeScoresOldestToNewest[d].join(' → ')})`).join(', ');
      items.push({ employeeId: p.id, name: p.name, severity: 'high', insight: `Falling: ${dims}.`, action: 'Ask what has changed and what support would help.' });
    }
    if (p.goals.missed > 0) {
      items.push({ employeeId: p.id, name: p.name, severity: 'medium', insight: `${p.goals.missed} goal${p.goals.missed === 1 ? '' : 's'} missed so far.`, action: 'Check whether the goal was realistic before the next one is set.' });
    }
    if (p.allScoresIdenticalLast4Reviews) {
      items.push({ employeeId: p.id, name: p.name, severity: 'medium', insight: 'Identical scores in all four of the last reviews.', action: 'Check the scores are still telling you something about this person.' });
    }
    if (p.monthsSinceReview >= 2) {
      items.push({ employeeId: p.id, name: p.name, severity: 'medium', insight: `Last reviewed ${p.monthsSinceReview} months ago.`, action: 'Schedule a review.' });
    }
  }
  const rank = { high: 0, medium: 1, positive: 2 };
  return items.sort((a, b) => rank[a.severity] - rank[b.severity]).slice(0, 6);
}
