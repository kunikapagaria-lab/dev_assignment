import { monthsBetween, monthLabel } from './dates';

const DIMS = ['output_quality', 'attendance', 'teamwork'];
export const DIM_LABEL = { output_quality: 'Output quality', attendance: 'Attendance', teamwork: 'Teamwork' };

const ym = (d) => d.slice(0, 7);

// What the Radar knows about each person as of the selected month. Everything here is
// computed in code, with the month each number belongs to, so nothing depends on the
// model remembering which month a score came from.
export function computeSignals(employees, reviews, notes, goals, nowMonth) {
  const upto = reviews.filter((r) => ym(r.month) <= nowMonth);
  const dist = Object.fromEntries(DIMS.map((d) => [DIM_LABEL[d], { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }]));
  upto.forEach((r) => DIMS.forEach((d) => dist[DIM_LABEL[d]][r[d]]++));

  const people = employees.map((e) => {
    const rs = upto.filter((r) => r.employee_id === e.id).sort((a, b) => b.month.localeCompare(a.month)); // newest first
    const [r0, r1, r2] = rs;
    const consecutive3 = !!(r2 && monthsBetween(ym(r2.month), ym(r1.month)) === 1 && monthsBetween(ym(r1.month), ym(r0.month)) === 1);

    const declines = [], rises = [];
    for (const d of DIMS) {
      if (consecutive3 && r2[d] > r1[d] && r1[d] > r0[d]) {
        declines.push({ dim: d, kind: 'steady', points: [r2, r1, r0].map((r) => ({ month: ym(r.month), score: r[d] })) });
      } else if (r1 && r1[d] - r0[d] >= 2) {
        declines.push({ dim: d, kind: 'sharp', points: [r1, r0].map((r) => ({ month: ym(r.month), score: r[d] })) });
      } else if (r1 && r0[d] - r1[d] >= 2) {
        rises.push({ dim: d, points: [r1, r0].map((r) => ({ month: ym(r.month), score: r[d] })) });
      }
    }
    const last4 = rs.slice(0, 4);
    const stalled = last4.length === 4 && DIMS.every((d) => last4.every((r) => r[d] === r0[d]));

    // Goals as they stood in the selected month: an outcome only counts once the goal's due month has arrived.
    const mine = goals.filter((g) => g.employee_id === e.id && ym(g.set_in_month) <= nowMonth);
    const asOf = (g) => (ym(g.due_month) <= nowMonth ? g.status : 'open');
    const count = (s) => mine.filter((g) => asOf(g) === s).length;

    return {
      id: e.id,
      name: e.name,
      reviewedInSelectedMonth: !!r0 && ym(r0.month) === nowMonth,
      latestReviewMonth: r0 ? ym(r0.month) : null,
      monthsSinceReview: r0 ? monthsBetween(ym(r0.month), nowMonth) : null,
      history: rs.slice(0, 4).map((r) => ({ month: ym(r.month), ...Object.fromEntries(DIMS.map((d) => [d, r[d]])) })),
      declines, rises,
      stalled: stalled ? { from: ym(last4[3].month), to: ym(last4[0].month) } : null,
      notesInSelectedMonth: notes.filter((n) => n.employee_id === e.id && ym(n.noted_on) === nowMonth).length,
      goals: { open: count('open'), met: count('met'), partly: count('partly'), missed: count('missed') },
    };
  });
  return { people, scoreDistribution: dist, totalReviews: upto.length, month: nowMonth };
}

const joinDims = (items, f) => items.map(f).join(' ');
const pts = (p) => p.points.map((x) => `${x.score} in ${monthLabel(x.month)}`).join(', then ');

// Every claim the Radar can make, written in code with its month and labelled dimension.
// The model may only rank these by id and suggest what to do; it never writes a fact.
export function buildClaims(signals) {
  const now = signals.month;
  const claims = [];
  for (const p of signals.people) {
    if (!p.latestReviewMonth) continue;
    const stale = p.reviewedInSelectedMonth ? '' : ` (${p.name.split(' ')[0]} has no review for ${monthLabel(now)} yet, so this is from the latest reviewed months.)`;
    const add = (kind, severity, fact) => claims.push({ id: `${p.id}:${kind}`, employeeId: p.id, name: p.name, kind, severity, fact: fact + stale });

    if (p.declines.length) {
      add('decline', 'high', joinDims(p.declines, (d) => d.kind === 'steady'
        ? `${DIM_LABEL[d.dim]} has fallen at each of the last three reviews: ${pts(d)}.`
        : `${DIM_LABEL[d.dim]} dropped sharply: ${pts(d)}.`));
    }
    if (p.goals.missed > 0) add('missed_goals', 'medium', `${p.goals.missed} goal${p.goals.missed === 1 ? '' : 's'} missed so far.`);
    if (p.stalled) add('stall', 'medium', `Identical scores in each of the last four reviews (${monthLabel(p.stalled.from)} to ${monthLabel(p.stalled.to)}).`);
    if (p.monthsSinceReview >= 2) add('gap', 'medium', `Last reviewed in ${monthLabel(p.latestReviewMonth)}, ${p.monthsSinceReview} months before ${monthLabel(now)}.`);
    if (p.rises.length) add('rise', 'positive', joinDims(p.rises, (d) => `${DIM_LABEL[d.dim]} rose sharply: ${pts(d)}.`));
  }
  const rank = { high: 0, medium: 1, positive: 2 };
  return claims.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

const DEFAULT_ACTION = {
  decline: 'Ask what has changed and what support would help.',
  missed_goals: 'Check whether the goal was realistic before the next one is set.',
  stall: 'Check the scores are still telling you something about this person.',
  gap: 'Schedule a review.',
  rise: 'Recognise the improvement, and ask what helped.',
};

// Attention list without the model: the same claims, ranked by severity.
export function fallbackAttention(signals) {
  return buildClaims(signals).slice(0, 6).map((c) => ({ employeeId: c.employeeId, name: c.name, severity: c.severity, insight: c.fact, action: DEFAULT_ACTION[c.kind] }));
}

export { DEFAULT_ACTION };
