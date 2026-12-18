import { monthLabel } from './dates';
import { DIM_LABEL, computeSignals, buildClaims } from './radar';
import { DIM_KEYS } from './validate';

// "Ask Radar": a question is turned into one of a fixed set of analyses (by the model, or by a
// clickable example), checked here, and answered from the saved data. The model never sees the
// data and never writes a number.

export const OPERATIONS = ['rank_average', 'rank_dimension', 'change', 'attention', 'missed_goals', 'not_reviewed', 'progress'];

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const ym = (d) => d.slice(0, 7);
const avg3 = (r) => (r.output_quality + r.attendance + r.teamwork) / 3;
const scoreText = (r) => `Output ${r.output_quality} · Attendance ${r.attendance} · Teamwork ${r.teamwork}`;
const f1 = (n) => n.toFixed(1);
const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}`;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const UNSUPPORTED = "I can't answer that from the review data. I can rank people, compare months, show who needs attention, who missed goals or who hasn't been reviewed, and show one person's progress.";

// Find the one employee a name refers to; never guess between two.
export function resolveEmployee(text, employees) {
  const t = String(text || '').trim().toLowerCase();
  if (!t) return { error: 'Which employee? Include a name, for example "Show Priya\'s progress".' };
  const exact = employees.filter((e) => e.name.toLowerCase() === t || e.id === t);
  const found = exact.length ? exact : employees.filter((e) => e.name.toLowerCase().split(' ').some((p) => p === t) || e.name.toLowerCase().startsWith(t));
  if (found.length === 1) return { employee: found[0] };
  if (found.length > 1) return { error: `More than one person matches "${text}": ${found.map((e) => e.name).join(', ')}. Use the full name.` };
  return { error: `I couldn't find an employee called "${text}".` };
}

const fail = (error) => ({ error });

// Check whatever the model (or a clickable example) produced. Returns { query } or { error } / { unsupported }.
// ctx: { selectedMonth, now, employees, reviewMonths }
export function normalizeQuery(raw, ctx) {
  const op = raw?.operation;
  if (!OPERATIONS.includes(op)) {
    const hit = raw?.employee ? resolveEmployee(raw.employee, ctx.employees) : null;
    return { unsupported: true, suggestion: hit?.employee ? { operation: 'progress', employeeId: hit.employee.id } : null };
  }
  const month = (v, fallback) => {
    const m = v ?? fallback;
    if (!MONTH_RE.test(m || '')) return { error: 'I could not work out which month you mean. Name the month and year, for example "December 2026".' };
    if (m > ctx.now) return { error: `${monthLabel(m)} is in the future.` };
    return { value: m };
  };
  const limit = Number.isInteger(raw.limit) ? Math.min(Math.max(raw.limit, 1), 20) : 5;
  const order = raw.order === 'lowest' ? 'lowest' : 'highest';

  if (op === 'change') {
    const a = month(raw.fromMonth, null), b = month(raw.toMonth, ctx.selectedMonth);
    if (a.error || b.error) return fail(a.error || b.error);
    if (a.value === b.value) return fail('Pick two different months to compare.');
    const [fromMonth, toMonth] = a.value < b.value ? [a.value, b.value] : [b.value, a.value];
    if (raw.dimension && !DIM_KEYS.includes(raw.dimension)) return fail('Unknown score area.');
    return { query: { operation: op, fromMonth, toMonth, direction: raw.direction === 'declined' ? 'declined' : 'improved', dimension: raw.dimension || null, limit } };
  }
  if (op === 'progress') {
    const hit = raw.employeeId ? { employee: ctx.employees.find((e) => e.id === raw.employeeId) } : resolveEmployee(raw.employee, ctx.employees);
    if (!hit.employee) return fail(hit.error || "I couldn't find that employee.");
    return { query: { operation: op, employeeId: hit.employee.id } };
  }
  const m = month(raw.month, ctx.selectedMonth);
  if (m.error) return fail(m.error);
  if (op === 'rank_dimension' && !DIM_KEYS.includes(raw.dimension)) return fail('Which score: output quality, attendance or teamwork?');
  return { query: { operation: op, month: m.value, order, dimension: op === 'rank_dimension' ? raw.dimension : null, limit } };
}

// Short sentence saying what is being answered, shown above every result so a misunderstanding is visible.
export function describeQuery(q, employees = []) {
  switch (q.operation) {
    case 'rank_average': return `${q.order === 'lowest' ? 'Lowest' : 'Highest'} average score · ${monthLabel(q.month)} (first ${q.limit})`;
    case 'rank_dimension': return `${q.order === 'lowest' ? 'Lowest' : 'Highest'} ${DIM_LABEL[q.dimension]} · ${monthLabel(q.month)} (first ${q.limit})`;
    case 'change': return `Biggest ${q.direction === 'declined' ? 'decline' : 'improvement'}${q.dimension ? ` in ${DIM_LABEL[q.dimension]}` : ''} · ${monthLabel(q.fromMonth)} → ${monthLabel(q.toMonth)}`;
    case 'attention': return `Who needs attention · as of ${monthLabel(q.month)}`;
    case 'missed_goals': return `Goals missed · due in ${monthLabel(q.month)}`;
    case 'not_reviewed': return `Not yet reviewed · ${monthLabel(q.month)}`;
    case 'progress': return `Progress over time · ${employees.find((e) => e.id === q.employeeId)?.name ?? ''}`;
    default: return '';
  }
}

// Take the first `limit` entries, then keep any that tie with the last one, so a tie is never hidden.
function withTies(sorted, key, limit) {
  const out = sorted.slice(0, limit);
  for (let i = limit; i < sorted.length && out.length < 20; i++) {
    if (Math.abs(key(sorted[i]) - key(out[out.length - 1])) < 1e-9) out.push(sorted[i]); else break;
  }
  return out;
}

const tieNote = (shown, limit) => (shown > limit ? `Showing ${shown}, because ${shown - limit} more ${shown - limit === 1 ? 'is' : 'are'} tied with the last place.` : '');
const inMonth = (reviews, m) => reviews.filter((r) => ym(r.month) === m);
const nameOf = (employees) => Object.fromEntries(employees.map((e) => [e.id, e.name]));

// Answer a validated query. data: { employees, reviews, goals, notes }.
// Returns { interpreted, coverage, rows: [{ employeeId, name, value, detail }], footnote }.
export function runQuery(q, data) {
  const { employees, reviews, goals, notes } = data;
  const names = nameOf(employees);
  const interpreted = describeQuery(q, employees);
  const result = (coverage, rows, footnote = '') => ({ interpreted, coverage, rows, footnote });

  if (q.operation === 'rank_average' || q.operation === 'rank_dimension') {
    const rs = inMonth(reviews, q.month);
    const val = q.operation === 'rank_average' ? avg3 : (r) => r[q.dimension];
    const sorted = [...rs].sort((a, b) => (q.order === 'lowest' ? val(a) - val(b) : val(b) - val(a)) || names[a.employee_id].localeCompare(names[b.employee_id]));
    const rows = withTies(sorted, val, q.limit).map((r) => ({ employeeId: r.employee_id, name: names[r.employee_id], value: q.operation === 'rank_average' ? f1(val(r)) : String(val(r)), detail: scoreText(r) }));
    const missing = employees.length - rs.length;
    return result(`Based on ${rs.length} of ${employees.length} reviews for ${monthLabel(q.month)}.`, rows,
      [rs.length === 0 ? `No reviews are saved for ${monthLabel(q.month)}.` : missing ? `${plural(missing, 'person', 'people')} not reviewed yet and not included.` : '', tieNote(rows.length, q.limit)].filter(Boolean).join(' '));
  }

  if (q.operation === 'change') {
    const from = Object.fromEntries(inMonth(reviews, q.fromMonth).map((r) => [r.employee_id, r]));
    const to = Object.fromEntries(inMonth(reviews, q.toMonth).map((r) => [r.employee_id, r]));
    const val = q.dimension ? (r) => r[q.dimension] : avg3;
    const both = employees.filter((e) => from[e.id] && to[e.id]).map((e) => ({ e, a: val(from[e.id]), b: val(to[e.id]), delta: val(to[e.id]) - val(from[e.id]) }));
    const wanted = both.filter((x) => (q.direction === 'declined' ? x.delta < -1e-9 : x.delta > 1e-9));
    wanted.sort((x, y) => (q.direction === 'declined' ? x.delta - y.delta : y.delta - x.delta) || x.e.name.localeCompare(y.e.name));
    const rows = withTies(wanted, (x) => x.delta, q.limit).map((x) => ({ employeeId: x.e.id, name: x.e.name, value: `${f1(x.a)} → ${f1(x.b)}`, detail: `${signed(x.delta)}` }));
    const left = employees.filter((e) => !(from[e.id] && to[e.id]));
    return result(`Based on ${plural(both.length, 'employee')} reviewed in both ${monthLabel(q.fromMonth)} and ${monthLabel(q.toMonth)}.`, rows,
      [rows.length === 0 && both.length ? `Nobody ${q.direction === 'declined' ? 'declined' : 'improved'} between these months.` : '', tieNote(rows.length, q.limit),
        left.length ? `Not included (missing a review in one of the months): ${left.map((e) => e.name).join(', ')}.` : ''].filter(Boolean).join(' '));
  }

  if (q.operation === 'attention') {
    const upto = reviews.filter((r) => ym(r.month) <= q.month);
    const claims = buildClaims(computeSignals(employees, upto, notes, goals, q.month)).filter((c) => c.severity !== 'positive');
    const rows = claims.slice(0, 10).map((c) => ({ employeeId: c.employeeId, name: c.name, value: c.severity === 'high' ? 'Needs attention' : 'Worth a look', detail: c.fact }));
    return result(`Based on all reviews and goals up to ${monthLabel(q.month)}.`, rows, rows.length === 0 ? 'Nothing stands out by the standard checks (declines, stalls, missed goals, long gaps).' : claims.length > 10 ? `Showing 10 of ${claims.length}.` : '');
  }

  if (q.operation === 'missed_goals') {
    const due = goals.filter((g) => ym(g.due_month) === q.month);
    const missed = due.filter((g) => g.status === 'missed');
    const byPerson = {};
    missed.forEach((g) => { (byPerson[g.employee_id] ||= []).push(g.title); });
    const rows = Object.entries(byPerson).sort((a, b) => b[1].length - a[1].length || names[a[0]].localeCompare(names[b[0]]))
      .map(([id, titles]) => ({ employeeId: id, name: names[id], value: plural(titles.length, 'goal'), detail: titles.join('; ') }));
    const open = due.filter((g) => g.status === 'open').length;
    return result(`${plural(due.length, 'goal')} due in ${monthLabel(q.month)}; ${due.length - open} judged, ${missed.length} missed.`, rows,
      [rows.length === 0 ? 'No goals due this month were missed.' : '', open ? `${plural(open, 'goal')} still open (not yet judged).` : ''].filter(Boolean).join(' '));
  }

  if (q.operation === 'not_reviewed') {
    const done = new Set(inMonth(reviews, q.month).map((r) => r.employee_id));
    const rows = employees.filter((e) => !done.has(e.id)).map((e) => {
      const n = notes.filter((x) => x.employee_id === e.id && ym(x.noted_on) === q.month).length;
      return { employeeId: e.id, name: e.name, value: n ? plural(n, 'note') : 'No notes', detail: '' };
    });
    return result(`${rows.length} of ${employees.length} not reviewed for ${monthLabel(q.month)}.`, rows, rows.length === 0 ? 'Everyone has a review for this month.' : '');
  }

  if (q.operation === 'progress') {
    const rs = reviews.filter((r) => r.employee_id === q.employeeId).sort((a, b) => a.month.localeCompare(b.month));
    const rows = rs.map((r) => ({ employeeId: q.employeeId, name: monthLabel(r.month), value: f1(avg3(r)), detail: scoreText(r) }));
    const change = rs.length >= 2 ? avg3(rs[rs.length - 1]) - avg3(rs[0]) : null;
    return result(rs.length ? `${plural(rs.length, 'review')}, ${monthLabel(rs[0].month)} to ${monthLabel(rs[rs.length - 1].month)}.` : 'No reviews yet.', rows,
      change === null ? '' : `Average ${f1(avg3(rs[0]))} → ${f1(avg3(rs[rs.length - 1]))} (${signed(change)}) across the reviews shown.`);
  }
  return result('', []);
}
