import { createClient } from '@supabase/supabase-js';
import { nextMonth } from './dates';

let client;
export function db() {
  if (!client) {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error('Supabase env vars missing (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)');
    }
    client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });
  }
  return client;
}

const unwrap = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

export async function reviewsFor(employeeId) {
  let q = db().from('reviews').select('*').order('month', { ascending: false });
  if (employeeId) q = q.eq('employee_id', employeeId);
  return unwrap(await q);
}

export async function goalsFor(employeeId) {
  let q = db().from('goals').select('*').order('due_month', { ascending: false }).order('created_at');
  if (employeeId) q = q.eq('employee_id', employeeId);
  return unwrap(await q);
}

// month is optional 'YYYY-MM'
export async function notesFor(employeeId, month) {
  let q = db().from('notes').select('*').order('noted_on', { ascending: false }).order('created_at', { ascending: false });
  if (employeeId) q = q.eq('employee_id', employeeId);
  if (month) q = q.gte('noted_on', `${month}-01`).lt('noted_on', `${nextMonth(month)}-01`);
  return unwrap(await q);
}
