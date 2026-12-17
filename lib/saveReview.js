import { nextMonth } from './dates';

const isMissingFunction = (e) => e?.code === 'PGRST202' || /could not find the function/i.test(e?.message || '');

// Saves the review, goal outcomes and next month's goals. Uses the save_review() Postgres function so it is
// one transaction; if that function hasn't been installed yet, falls back to sequential writes.
export async function saveReview(db, { employeeId, managerId, month, scores, comment, goalUpdates, newGoals }) {
  const { data, error } = await db.rpc('save_review', {
    p_employee: employeeId, p_manager: managerId, p_month: `${month}-01`,
    p_output: scores.output_quality, p_attendance: scores.attendance, p_teamwork: scores.teamwork,
    p_comment: comment, p_goal_updates: goalUpdates, p_new_goals: newGoals,
  });
  if (!error) return data;
  if (!isMissingFunction(error)) throw new Error(error.message);

  const now = new Date().toISOString();
  const up = await db.from('reviews').upsert(
    { employee_id: employeeId, manager_id: managerId, month: `${month}-01`, ...scores, comment, updated_at: now },
    { onConflict: 'employee_id,month' },
  ).select().single();
  if (up.error) throw new Error(up.error.message);
  for (const u of goalUpdates) {
    const { error: e } = await db.from('goals').update({ status: u.status, evidence: u.evidence, updated_at: now }).eq('id', u.id).eq('employee_id', employeeId);
    if (e) throw new Error(e.message);
  }
  const del = await db.from('goals').delete().eq('employee_id', employeeId).eq('set_in_month', `${month}-01`).eq('status', 'open');
  if (del.error) throw new Error(del.error.message);
  if (newGoals.length) {
    const ins = await db.from('goals').insert(newGoals.map((g) => ({ ...g, employee_id: employeeId, set_in_month: `${month}-01`, due_month: `${nextMonth(month)}-01` })));
    if (ins.error) throw new Error(ins.error.message);
  }
  return up.data;
}
