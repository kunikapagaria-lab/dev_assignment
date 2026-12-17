import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { findUser } from '@/lib/users';
import { db } from '@/lib/supabase';
import { currentMonth, today } from '@/lib/dates';
import { validateNote } from '@/lib/validate';
import { dbMessage } from '@/lib/errors';

const err = (m, s) => NextResponse.json({ error: m }, { status: s });

export async function POST(req) {
  const me = await getSession();
  if (!me || me.role !== 'manager') return err('Forbidden', 403);
  const b = await req.json().catch(() => ({}));
  const emp = findUser(b.employeeId);
  if (!emp || emp.role !== 'employee') return err('Unknown employee', 400);
  const v = validateNote(b);
  if (v.error) return err(v.error, 400);
  // Notes for the current month are dated today; for a past month, the 1st of that month.
  const noted_on = v.value.month === currentMonth() ? today() : `${v.value.month}-01`;
  const { data, error } = await db().from('notes').insert({ employee_id: emp.id, manager_id: me.id, note: v.value.note, noted_on }).select().single();
  if (error) return err(dbMessage(error, 'save the note'), 500);
  return NextResponse.json(data);
}

export async function PATCH(req) {
  const me = await getSession();
  if (!me || me.role !== 'manager') return err('Forbidden', 403);
  const b = await req.json().catch(() => ({}));
  const note = String(b.note ?? '').trim();
  if (!b.id) return err('id required', 400);
  if (!note) return err('The note is empty.', 400);
  if (note.length > 500) return err('Notes are limited to 500 characters.', 400);
  const { data, error } = await db().from('notes').update({ note }).eq('id', b.id).select().single();
  if (error) return err(dbMessage(error, 'update the note'), 500);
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
