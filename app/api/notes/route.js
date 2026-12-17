import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { findUser } from '@/lib/users';
import { db } from '@/lib/supabase';
import { currentMonth } from '@/lib/dates';
import { dbMessage } from '@/lib/errors';

const err = (m, s) => NextResponse.json({ error: m }, { status: s });

export async function POST(req) {
  const me = await getSession();
  if (!me || me.role !== 'manager') return err('Forbidden', 403);
  const b = await req.json().catch(() => ({}));
  const emp = findUser(b.employeeId);
  if (!emp || emp.role !== 'employee') return err('Unknown employee', 400);
  const note = String(b.note || '').trim();
  if (!note) return err('Note is empty', 400);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(b.month || '')) return err('Month must be YYYY-MM', 400);
  if (b.month > currentMonth()) return err("Can't add notes to a future month.", 400);
  // Notes for the current month are dated today; for a past month, the 1st of that month.
  const noted_on = b.month === currentMonth() ? new Date().toISOString().slice(0, 10) : `${b.month}-01`;
  const { data, error } = await db().from('notes').insert({ employee_id: emp.id, manager_id: me.id, note: note.slice(0, 500), noted_on }).select().single();
  if (error) return err(dbMessage(error, 'save the note'), 500);
  return NextResponse.json(data);
}

export async function DELETE(req) {
  const me = await getSession();
  if (!me || me.role !== 'manager') return err('Forbidden', 403);
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return err('id required', 400);
  const { error } = await db().from('notes').delete().eq('id', id);
  if (error) return err(dbMessage(error, 'delete the note'), 500);
  return NextResponse.json({ ok: true });
}
