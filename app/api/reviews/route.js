import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { findUser } from '@/lib/users';
import { db, reviewsFor, goalsFor } from '@/lib/supabase';
import { nextMonth, currentMonth } from '@/lib/dates';
import { STATUSES } from '@/lib/goals';
import { dbMessage } from '@/lib/errors';

const err = (m, s) => NextResponse.json({ error: m }, { status: s });
const validScore = (n) => Number.isInteger(n) && n >= 1 && n <= 5;
const DIM_KEYS = ['output_quality', 'attendance', 'teamwork'];

// Employees get their own reviews; managers can pass ?employeeId=
export async function GET(req) {
  const me = await getSession();
  if (!me) return err('Unauthorized', 401);
  const asked = new URL(req.url).searchParams.get('employeeId');
  const target = me.role === 'manager' ? asked : me.id;
  try { return NextResponse.json(await reviewsFor(target)); } catch (e) { return err(dbMessage(e, 'load reviews'), 500); }
}

// Manager submits (or revises) the review for an employee+month, together with
// the outcome of last month's goals and the goals for next month.
export async function POST(req) {
  const me = await getSession();
  if (!me) return err('Unauthorized', 401);
  if (me.role !== 'manager') return err('Only managers can submit reviews', 403);
  const b = await req.json().catch(() => ({}));
  const emp = findUser(b.employeeId);
  if (!emp || emp.role !== 'employee') return err('Unknown employee', 400);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(b.month || '')) return err('Month must be YYYY-MM', 400);
  if (b.month > currentMonth()) return err("Can't review a future month.", 400);
  const { output_quality, attendance, teamwork } = b;
  if (![output_quality, attendance, teamwork].every(validScore)) return err('All three scores must be integers 1-5', 400);
  const comment = String(b.comment || '').trim();
  if (!comment) return err('A written comment is required', 400);

  const newGoals = (Array.isArray(b.new_goals) ? b.new_goals : [])
    .map((g) => ({ title: String(g.title || '').trim().slice(0, 160), measure: String(g.measure || '').trim().slice(0, 300), dimension: g.dimension }))
    .filter((g) => g.title && g.measure && DIM_KEYS.includes(g.dimension))
    .slice(0, 3);

  try {
    const { data, error } = await db().from('reviews').upsert(
      { employee_id: emp.id, manager_id: me.id, month: `${b.month}-01`, output_quality, attendance, teamwork, comment: comment.slice(0, 2000), updated_at: new Date().toISOString() },
      { onConflict: 'employee_id,month' },
    ).select().single();
    if (error) throw new Error(error.message);

    // 1) Record outcomes of goals being evaluated (only this employee's goals)
    const mine = await goalsFor(emp.id);
    for (const u of Array.isArray(b.goal_updates) ? b.goal_updates : []) {
      if (!mine.some((g) => g.id === u.id) || !STATUSES.includes(u.status)) continue;
      const { error: e } = await db().from('goals').update({ status: u.status, evidence: String(u.evidence || '').slice(0, 400), updated_at: new Date().toISOString() }).eq('id', u.id);
      if (e) throw new Error(e.message);
    }

    // 2) Replace still-open goals previously set by this month's review, then insert the new set
    const { error: delErr } = await db().from('goals').delete().eq('employee_id', emp.id).eq('set_in_month', `${b.month}-01`).eq('status', 'open');
    if (delErr) throw new Error(delErr.message);
    if (newGoals.length) {
      const { error: insErr } = await db().from('goals').insert(
        newGoals.map((g) => ({ ...g, employee_id: emp.id, set_in_month: `${b.month}-01`, due_month: `${nextMonth(b.month)}-01` })),
      );
      if (insErr) throw new Error(insErr.message);
    }
    return NextResponse.json(data);
  } catch (e) { return err(dbMessage(e, 'save the review'), 500); }
}
