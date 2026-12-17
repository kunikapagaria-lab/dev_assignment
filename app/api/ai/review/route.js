import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { findUser } from '@/lib/users';
import { reviewsFor, notesFor, goalsFor } from '@/lib/supabase';
import { gemini, fmtHistory } from '@/lib/gemini';
import { goalsToEvaluate, STATUSES } from '@/lib/goals';
import { trendFlags } from '@/lib/trend';
import { currentMonth } from '@/lib/dates';
import { rateLimit } from '@/lib/ratelimit';
import { aiMessage } from '@/lib/errors';

const DIMS = ['output_quality', 'attendance', 'teamwork'];
const str = { type: 'STRING' };
const FLAGS = {
  type: 'ARRAY',
  items: { type: 'OBJECT', properties: { type: { type: 'STRING', enum: ['consistency', 'language', 'coverage'] }, message: str }, required: ['type', 'message'] },
};

const ASSEMBLE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    scores: { type: 'OBJECT', properties: { output_quality: { type: 'INTEGER' }, attendance: { type: 'INTEGER' }, teamwork: { type: 'INTEGER' } }, required: DIMS },
    comment: str,
    evidence: { type: 'ARRAY', items: { type: 'OBJECT', properties: { dimension: { type: 'STRING', enum: DIMS }, text: str }, required: ['dimension', 'text'] } },
    flags: FLAGS,
    goal_updates: { type: 'ARRAY', items: { type: 'OBJECT', properties: { id: str, status: { type: 'STRING', enum: ['met', 'partly', 'missed', 'open'] }, evidence: str }, required: ['id', 'status', 'evidence'] } },
    new_goals: { type: 'ARRAY', items: { type: 'OBJECT', properties: { title: str, measure: str, dimension: { type: 'STRING', enum: DIMS } }, required: ['title', 'measure', 'dimension'] } },
  },
  required: ['scores', 'comment', 'evidence', 'flags', 'goal_updates', 'new_goals'],
};
const CHECK_SCHEMA = { type: 'OBJECT', properties: { flags: FLAGS }, required: ['flags'] };
const REWRITE_SCHEMA = { type: 'OBJECT', properties: { comment: str, note: str }, required: ['comment', 'note'] };

const REWRITE_SYSTEM = `You help a manager polish the written comment of a monthly performance review, addressed to the employee ("you"). You get the manager's own draft, plus context (scores, this month's notes, earlier reviews).
Task "improve": rewrite the draft so it is clear, specific, balanced and constructive, in a natural human tone. Keep every fact and the manager's meaning; keep roughly the same length. Fix vague or personality-based wording by describing observable behaviour.
Task "expand": turn the draft into a fuller comment of about 4-6 sentences: what went well, what to improve, and one concrete next step. Add substance ONLY from the draft, the notes, the scores and earlier reviews.
Rules for both: never invent events, numbers or names. If the draft is too thin to expand without guessing, expand carefully and put a short message to the manager in "note" asking for the specific detail needed (otherwise "note" is an empty string). Output the comment as plain text, no headings or bullets.`;

const RUBRIC = `Scoring scale (1-5) for each of Output Quality, Attendance, Teamwork: 1 = serious problem, 2 = below expectations, 3 = meets expectations, 4 = strong, 5 = exceptional. 3 is the default for "no notable issues".`;

const ASSEMBLE_SYSTEM = `You help a manager of a small team turn a month of quick observation notes into a fair monthly review. The manager reviews and edits everything you propose; you never decide alone.
${RUBRIC}
You receive: the manager's dated notes for this month, the employee's previous reviews, and goals that were set last month and now need an outcome.
Produce:
- "scores": proposed score per dimension, justified ONLY by the notes and, for context, history. If the notes contain nothing about a dimension, give 3 and add a "coverage" flag saying there was no evidence.
- "evidence": for each dimension that the notes touch, one short line citing the specific note(s) behind the score.
- "comment": 2-4 sentences addressed to the employee ("you"): specific, balanced, constructive, naming concrete events from the notes, ending with one next step. Never invent events. Mention progress on last month's goals if relevant.
- "flags" (0-4, addressed to the manager, one sentence each): "consistency" = notes point to a different score than the history would suggest or notes conflict; "language" = vague or personality-based wording in the notes that should be rewritten as observable behaviour; "coverage" = a dimension with no evidence. Do not flag for the sake of flagging.
- "goal_updates": one entry per goal listed under "Goals to evaluate", using its exact id. Status: met / partly / missed, judged against that goal's measure using the notes. If the notes give no evidence, use "open" and say so in the evidence field. Evidence: one sentence citing notes.
- "new_goals": 1-3 goals for NEXT month, derived from the weakest or declining dimension and recurring feedback in history. Each goal must be MEASURABLE: "title" is short and action-oriented; "measure" states a concrete target and how it will be checked within one month (a number, count, deadline or yes/no observable). Avoid vague goals like "communicate better". If a previous goal was missed or partly met, you may carry it forward, reworded and smaller.`;

const CHECK_SYSTEM = `You are a second pair of eyes for a manager about to submit a monthly review. You receive the final scores and comment they wrote, their notes for the month, and prior reviews. Return a short list (0-4) of "flags", each one sentence addressed to the manager: "consistency" (scores contradict the comment or notes), "language" (vague or personality-based wording that should describe observable behaviour), "coverage" (a score with no supporting evidence in notes or comment). Return an empty list if everything is coherent. Do not flag for the sake of flagging.
${RUBRIC}`;

export async function POST(req) {
  const me = await getSession();
  if (!me || me.role !== 'manager') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const limit = rateLimit(`ai:${me.id}`, 30, 10 * 60 * 1000);
  if (!limit.ok) return NextResponse.json({ error: 'Too many AI requests. Wait a minute and try again.' }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const emp = findUser(b.employeeId);
  if (!emp || emp.role !== 'employee') return NextResponse.json({ error: 'Unknown employee' }, { status: 400 });
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(b.month || '')) return NextResponse.json({ error: 'Month must be YYYY-MM' }, { status: 400 });
  if (b.month > currentMonth()) return NextResponse.json({ error: "Can't review a future month." }, { status: 400 });
  const mode = ['check', 'rewrite'].includes(b.mode) ? b.mode : 'assemble';

  try {
    const [allReviews, notes, allGoals] = await Promise.all([reviewsFor(emp.id), notesFor(emp.id, b.month), goalsFor(emp.id)]);
    if (mode === 'assemble' && notes.length === 0) {
      return NextResponse.json({ error: 'Add at least one note for this month first - the AI works from your observations.' }, { status: 400 });
    }
    const history = allReviews.filter((r) => r.month.slice(0, 7) < b.month).slice(0, 6);
    const evalGoals = goalsToEvaluate(allGoals, b.month);
    const notesText = notes.length ? [...notes].reverse().map((n) => `${n.noted_on}: ${n.note}`).join('\n') : '(no notes this month)';
    const goalsText = evalGoals.length ? evalGoals.map((g) => `id=${g.id} | ${g.title} | measure: ${g.measure} | current status: ${g.status}`).join('\n') : '(none)';

    if (mode === 'rewrite') {
      const text = String(b.comment || '').trim();
      if (text.length < 5) return NextResponse.json({ error: 'Write a few words first, then the AI can work on them.' }, { status: 400 });
      const style = b.style === 'expand' ? 'expand' : 'improve';
      const scored = DIMS.every((k) => Number.isInteger(b[k]) && b[k] >= 1 && b[k] <= 5);
      const out = await gemini({
        system: REWRITE_SYSTEM,
        prompt: `Task: ${style}\nEmployee: ${emp.name}\nMonth: ${b.month}\n${scored ? `Scores: quality ${b.output_quality}, attendance ${b.attendance}, teamwork ${b.teamwork}` : 'Scores: not set yet'}\n\nManager's draft comment:\n${text.slice(0, 2000)}\n\nNotes this month:\n${notesText}\n\nPrevious reviews (newest first):\n${fmtHistory(history)}`,
        schema: REWRITE_SCHEMA,
      });
      return NextResponse.json({ comment: String(out.comment || '').trim(), note: String(out.note || '').trim() });
    }

    if (mode === 'check') {
      const s = (k) => Number.isInteger(b[k]) && b[k] >= 1 && b[k] <= 5;
      if (!DIMS.every(s) || !String(b.comment || '').trim()) return NextResponse.json({ error: 'Set all scores and write a comment first.' }, { status: 400 });
      const out = await gemini({
        system: CHECK_SYSTEM,
        prompt: `Employee: ${emp.name}\nMonth: ${b.month}\nScores: quality ${b.output_quality}, attendance ${b.attendance}, teamwork ${b.teamwork}\nManager's comment: ${String(b.comment).slice(0, 2000)}\n\nNotes this month:\n${notesText}\n\nPrevious reviews (newest first):\n${fmtHistory(history)}`,
        schema: CHECK_SCHEMA,
      });
      return NextResponse.json({ flags: [...trendFlags(b, history), ...(out.flags || []).filter((f) => f.type !== 'trend')] });
    }

    const out = await gemini({
      system: ASSEMBLE_SYSTEM,
      prompt: `Employee: ${emp.name}\nMonth being reviewed: ${b.month}\n\nNotes this month (dated):\n${notesText}\n\nPrevious reviews (newest first):\n${fmtHistory(history)}\n\nGoals to evaluate:\n${goalsText}`,
      schema: ASSEMBLE_SCHEMA,
    });
    // Never trust model output blindly: clamp scores, drop unknown goal ids/statuses.
    const clamp = (n) => Math.min(5, Math.max(1, Math.round(Number(n) || 3)));
    const finalScores = Object.fromEntries(DIMS.map((k) => [k, clamp(out.scores?.[k])]));
    return NextResponse.json({
      scores: finalScores,
      comment: String(out.comment || ''),
      evidence: (out.evidence || []).filter((e) => DIMS.includes(e.dimension)),
      flags: [...trendFlags(finalScores, history), ...(out.flags || []).filter((f) => f.type !== 'trend')], // trend flags come from code, not the model
      goal_updates: (out.goal_updates || []).filter((u) => evalGoals.some((g) => g.id === u.id) && STATUSES.includes(u.status)),
      new_goals: (out.new_goals || []).filter((g) => g.title && g.measure && DIMS.includes(g.dimension)).slice(0, 3),
    });
  } catch (e) {
    return NextResponse.json({ error: aiMessage(e) }, { status: 502 });
  }
}
