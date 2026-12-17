import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { reviewsFor, notesFor, goalsFor } from '@/lib/supabase';
import { EMPLOYEES } from '@/lib/users';

import ManagerClient from './ManagerClient';

export const dynamic = 'force-dynamic';
const msg = (e) => (process.env.NODE_ENV === 'production' ? 'The database is unavailable right now.' : e.message);


export default async function ManagerPage() {
  const me = await getSession();
  if (!me) redirect('/');
  if (me.role !== 'manager') redirect('/employee');
  let data = null, error = '';
  try {
    const [reviews, notes, goals] = await Promise.all([reviewsFor(), notesFor(), goalsFor()]);
    data = { reviews, notes, goals };
  } catch (e) { console.error('[manager]', e.message); error = msg(e); }
  return (
    <>
      {error ? <div className="page"><div className="card err">Could not load data: {error}<p className="muted">If this mentions a missing table, run the v2 section of supabase/schema.sql.</p></div></div>
        : <ManagerClient me={{ name: me.name, role: me.role }} employees={EMPLOYEES.map(({ id, name }) => ({ id, name }))} {...data} />}
    </>
  );
}
