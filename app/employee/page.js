import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { reviewsFor, goalsFor } from '@/lib/supabase';
import { currentMonth, monthLabel } from '@/lib/dates';
import Shell from '@/components/Shell';
import { Avatar, DIMS, Delta, avg, tone } from '@/components/ScoreBars';

export const dynamic = 'force-dynamic';
const msg = (e) => (process.env.NODE_ENV === 'production' ? 'The database is unavailable right now.' : e.message);

const STATUS = { open: 'In progress', met: 'Met', partly: 'Partly met', missed: 'Missed' };
const short = (m) => new Date(m.slice(0, 7) + '-01T00:00:00').toLocaleDateString('en', { month: 'short' });
const shortY = (m) => new Date(m.slice(0, 7) + '-01T00:00:00').toLocaleDateString('en', { month: 'short', year: 'numeric' });

export default async function EmployeePage() {
  const me = await getSession();
  if (!me) redirect('/');
  if (me.role !== 'employee') redirect('/manager');
  let reviews = [], goals = [], error = '';
  try { [reviews, goals] = await Promise.all([reviewsFor(me.id), goalsFor(me.id)]); } catch (e) { console.error('[employee]', e.message); error = msg(e); }

  const latest = reviews[0], prev = reviews[1];
  const first = reviews[reviews.length - 1];
  const active = goals.filter((g) => g.status === 'open');
  // A goal's outcome is recorded at the first review on or after its due month, which is
  // later than the due month itself if that month was skipped, so attach it there.
  const oldestFirst = [...reviews].reverse();
  const judgedAt = {};
  goals.filter((g) => g.status !== 'open').forEach((g) => {
    const at = oldestFirst.find((r) => r.month.slice(0, 7) >= g.due_month.slice(0, 7));
    if (at) (judgedAt[at.id] ||= []).push(g);
  });
  const resolvedFor = (review) => judgedAt[review.id] || [];
  const overdue = (g) => g.due_month.slice(0, 7) < currentMonth();

  return (
    <Shell name={me.name}>
      <div className="profile">
        {error && <div className="err">Could not load data: {error}</div>}

        <header className="phead">
          <Avatar name={me.name} size="xl" />
          <div className="grow">
            <h1>{me.name}</h1>
            <p className="muted">
              {reviews.length ? `${reviews.length} review${reviews.length === 1 ? '' : 's'} · since ${monthLabel(first.month)}` : 'No reviews yet'}
            </p>
          </div>
          {latest && (
            <div className="pscore">
              <div className="muted">{monthLabel(latest.month)}</div>
              <div className="row" style={{ alignItems: 'baseline', gap: '.6rem' }}>
                <b>{avg(latest).toFixed(1)}</b>
                {prev && <Delta d={avg(latest) - avg(prev)} label={` from ${short(prev.month)}`} />}
              </div>
            </div>
          )}
        </header>

        {!latest && <p className="empty">Your first review will appear here.</p>}

        {latest && (
          <div className="pgrid">
            <section>
              <div className="label">Timeline</div>
              <div className="list">
                {reviews.map((r, i) => (
                  <details className="tl" key={r.id} open={i === 0}>
                    <summary>
                      <span className="mo">{shortY(r.month)}</span>
                      <span className={`chip ${tone(avg(r))}`}>{avg(r).toFixed(1)}</span>
                      <span className="dims">{DIMS.map(([k, l]) => <span key={k}>{l.split(' ')[0]} <b>{r[k]}</b>{reviews[i + 1] && <> <Delta d={r[k] - reviews[i + 1][k]} /></>}</span>)}</span>
                      <span className="spacer" />
                    </summary>
                    <div className="body">
                      <p>{r.comment}</p>
                      {resolvedFor(r).map((g) => (
                        <div className="goalres" key={g.id}>
                          <span className={`sdot ${g.status}`} />
                          <span><b>{g.title}</b>: {STATUS[g.status].toLowerCase()}{g.evidence ? `. ${g.evidence}` : ''}</span>
                        </div>
                      ))}
                    </div>
                  </details>
                ))}
              </div>
            </section>

            <aside className="pside">
              <section>
                <div className="label">Latest scores</div>
                <div className="list">
                  {DIMS.map(([k, label]) => (
                    <div className="kv" key={k}>
                      <span>{label}</span>
                      <b>{latest[k]} {prev && <Delta d={latest[k] - prev[k]} />}</b>
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <div className="label">Goals</div>
                {active.length === 0 ? <p className="muted">None right now. Your manager sets them at each review.</p> : (
                  <div className="list">
                    {active.map((g) => (
                      <div className="pgoal" key={g.id}>
                        <span className="sdot" /><div><div>{g.title}</div><div className="muted">{g.measure} · {({ output_quality: 'Output quality', attendance: 'Attendance', teamwork: 'Teamwork' })[g.dimension]} · {overdue(g) ? `overdue since ${monthLabel(g.due_month)}` : `due ${monthLabel(g.due_month)}`}</div></div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </aside>
          </div>
        )}
      </div>
    </Shell>
  );
}
