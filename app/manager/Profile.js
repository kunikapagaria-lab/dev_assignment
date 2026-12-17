'use client';
import { useMemo } from 'react';
import { Avatar, avg, tone } from '@/components/ScoreBars';
import { currentMonth, monthLabel } from '@/lib/dates';

export default function Profile({ me, employees, reviews, notes, goals, onOpen }) {
  const now = currentMonth();
  const byId = Object.fromEntries(employees.map((e) => [e.id, e.name]));

  const s = useMemo(() => {
    const thisMonth = reviews.filter((r) => r.month.slice(0, 7) === now);
    const judged = goals.filter((g) => g.status !== 'open');
    const mean = reviews.length ? reviews.reduce((t, r) => t + avg(r), 0) / reviews.length : null;
    return {
      total: reviews.length,
      thisMonth: thisMonth.length,
      mean,
      notesThisMonth: notes.filter((n) => n.noted_on.slice(0, 7) === now).length,
      metRate: judged.length ? Math.round((judged.filter((g) => g.status === 'met').length / judged.length) * 100) : null,
      recent: [...reviews].sort((a, b) => (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at)).slice(0, 6),
    };
  }, [reviews, notes, goals, now]);

  const stats = [
    [`${s.thisMonth}/${employees.length}`, 'Reviewed this month'],
    [s.total, 'Reviews written'],
    [s.mean ? s.mean.toFixed(1) : '–', 'Average score given'],
    [s.metRate === null ? '–' : `${s.metRate}%`, 'Goals met'],
  ];

  return (
    <div className="col">
      <header className="row" style={{ gap: '1.1rem' }}>
        <Avatar name={me.name} size="md" />
        <div>
          <h1 style={{ fontSize: '1.7rem' }}>{me.name}</h1>
          <p className="muted">Manager · {employees.length} people · {s.notesThisMonth} notes this month</p>
        </div>
      </header>

      <div className="trio" style={{ gap: '2.8rem', flexWrap: 'wrap' }}>
        {stats.map(([n, l]) => <div key={l}><b>{n}</b><span className="muted">{l}</span></div>)}
      </div>

      <section>
        <div className="label">Recent reviews</div>
        {s.recent.length === 0 && <div className="empty">Nothing yet.</div>}
        <div className="list">
          {s.recent.map((r) => (
            <button className="item prow" key={r.id} onClick={() => onOpen(r.employee_id)}>
              <Avatar name={byId[r.employee_id] || '?'} />
              <span className="grow">{byId[r.employee_id]}</span>
              <span className="muted">{monthLabel(r.month)}</span>
              <span className={`chip ${tone(avg(r))}`}>{avg(r).toFixed(1)}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
