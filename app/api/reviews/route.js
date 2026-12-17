import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { findUser } from '@/lib/users';
import { db, reviewsFor, goalsFor } from '@/lib/supabase';
import { nextMonth, currentMonth } from '@/lib/dates';
import { validateReview } from '@/lib/validate';
import { dbMessage } from '@/lib/errors';

const err = (m, s) => NextResponse.json({ error: m }, { status: s });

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

  try {
    const v = validateReview(b, { goals: await goalsFor(emp.id), now: currentMonth() });
    if (v.error) return err(v.error, 400);
    const { month, scores, comment, newGoals, goalUpdates } = v.value;

    const { data, error } = await db().from('reviews').upsert(
      { employee_id: emp.id, manager_id: me.id, month: `${month}-01`, ...scores, comment, updated_at: new Date().toISOString() },
      { onConflict: 'employee_id,month' },
    ).select().single();
    if (error) throw new Error(error.message);

    for (const u of goalUpdates) {
      const { error: e } = await db().from('goals').update({ status: u.status, evidence: u.evidence, updated_at: new Date().toISOString() }).eq('id', u.id).eq('employee_id', emp.id);
      if (e) throw new Error(e.message);
    }
    const { error: delErr } = await db().from('goals').delete().eq('employee_id', emp.id).eq('set_in_month', `${month}-01`).eq('status', 'open');
    if (delErr) throw new Error(delErr.message);
    if (newGoals.length) {
      const { error: insErr } = await db().from('goals').insert(newGoals.map((g) => ({ ...g, employee_id: emp.id, set_in_month: `${month}-01`, due_month: `${nextMonth(month)}-01` })));
      if (insErr) throw new Error(insErr.message);
    }
    return NextResponse.json(data);
  } catch (e) { return err(dbMessage(e, 'save the review'), 500); }
}
