'use client';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Shell from '@/components/Shell';
import { Avatar, DIMS, avg, tone } from '@/components/ScoreBars';
import { currentMonth, monthLabel, shiftMonth } from '@/lib/dates';
import NotesCard from './NotesCard';
import ReviewForm from './ReviewForm';
import Radar from './Radar';
import Profile from './Profile';

const NAV = [{ key: 'review', label: 'Reviews' }, { key: 'radar', label: 'Radar' }];
const SearchIcon = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>;

// Open on someone who still needs a review (preferably with notes waiting), not just the first name.
function pickStart(employees, reviews, notes) {
  const m = currentMonth();
  const done = new Set(reviews.filter((r) => r.month.slice(0, 7) === m).map((r) => r.employee_id));
  const withNotes = new Set(notes.filter((n) => n.noted_on.slice(0, 7) === m).map((n) => n.employee_id));
  return (employees.find((e) => !done.has(e.id) && withNotes.has(e.id)) || employees.find((e) => !done.has(e.id)) || employees[0]).id;
}

export default function ManagerClient({ me, employees, reviews, notes, goals }) {
  const [view, setView] = useState('review');
  const [empId, setEmp] = useState(() => pickStart(employees, reviews, notes));
  const [month, setMonth] = useState(currentMonth());
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all'); // all | todo | notes
  const [toast, setToast] = useState('');
  const searchRef = useRef(null);
  // false while server-rendering, true in the browser: the review form reads saved drafts from localStorage
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);

  const emp = employees.find((e) => e.id === empId);
  const history = useMemo(() => reviews.filter((r) => r.employee_id === empId), [reviews, empId]);
  const last = history.find((r) => r.month.slice(0, 7) < month); // most recent earlier review
  const done = useMemo(() => new Set(reviews.filter((r) => r.month.slice(0, 7) === month).map((r) => r.employee_id)), [reviews, month]);
  const noteCount = useMemo(() => {
    const c = {};
    notes.filter((n) => n.noted_on.slice(0, 7) === month).forEach((n) => { c[n.employee_id] = (c[n.employee_id] || 0) + 1; });
    return c;
  }, [notes, month]);
  const shown = employees.filter((e) => e.name.toLowerCase().includes(q.trim().toLowerCase())
    && (filter === 'all' || (filter === 'todo' && !done.has(e.id)) || (filter === 'notes' && !done.has(e.id) && noteCount[e.id])));
  const todo = employees.length - done.size;

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 3500); return () => clearTimeout(t); }, [toast]);

  // After a first-time submit, move on to the next person who still needs a review.
  function onSaved(wasUpdate) {
    const finished = new Set([...done, empId]);
    const next = employees.find((e) => !finished.has(e.id) && noteCount[e.id]) || employees.find((e) => !finished.has(e.id));
    if (wasUpdate || !next) { setToast(`Review for ${emp.name} saved${!next && !wasUpdate ? '. Everyone is reviewed for this month.' : ''}`); return; }
    setToast(`Review for ${emp.name} saved. Next: ${next.name}`);
    setEmp(next.id);
  }

  const openSearch = () => { setSearching(true); setTimeout(() => searchRef.current?.focus(), 0); };
  const closeSearch = () => { setSearching(false); setQ(''); };
  const openEmployee = (id) => { setEmp(id); setView('review'); };

  return (
    <Shell name={me.name} items={NAV} active={view} onSelect={setView} onProfile={() => setView('profile')}>
      {view === 'radar' ? (
        <Radar userId={me.id} employees={employees} reviews={reviews} goals={goals} onOpen={openEmployee} />
      ) : view === 'profile' ? (
        <Profile me={me} employees={employees} reviews={reviews} notes={notes} goals={goals} onOpen={openEmployee} />
      ) : (
        <>
          <header className="mhead">
            <div>
              <div className="monthnav">
                <button type="button" className="ghost" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
                <h1>{monthLabel(month)}</h1>
                <button type="button" className="ghost" aria-label="Next month" disabled={month >= currentMonth()} onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
              </div>
              <p className="muted">Monthly reviews · {done.size} of {employees.length} done</p>
            </div>
            <button type="button" className="mchip" onClick={() => setView('profile')} title="Your profile">
              <Avatar name={me.name} />
              <span><b>{me.name}</b><small>Manager</small></span>
            </button>
          </header>

          <div className="rgrid">
            <nav className="rail" aria-label="Team">
              <div className="railhead">
                {searching ? (
                  <div className="search">
                    <SearchIcon />
                    <input ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && closeSearch()} placeholder="Search team" aria-label="Search team" />
                    <button type="button" className="x" title="Close search" onClick={closeSearch}>×</button>
                  </div>
                ) : (
                  <>
                    <span className="label" style={{ margin: 0 }}>Team</span>
                    <button type="button" className="ghost iconbtn" title="Search team" aria-label="Search team" onClick={openSearch}><SearchIcon /></button>
                  </>
                )}
              </div>
              <div className="chips" role="group" aria-label="Filter team">
                {[['all', 'All'], ['todo', `To do ${todo}`], ['notes', 'Has notes']].map(([k, l]) => (
                  <button type="button" key={k} aria-pressed={filter === k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>
                ))}
              </div>
              {shown.map((e) => (
                <button key={e.id} className={e.id === empId ? 'on' : ''} onClick={() => setEmp(e.id)} aria-current={e.id === empId}>
                  <Avatar name={e.name} />
                  <span className="nm">{e.name}</span>
                  <span className={`st ${done.has(e.id) ? 'done' : noteCount[e.id] ? 'notes' : ''}`} title={done.has(e.id) ? 'Reviewed' : noteCount[e.id] ? `${noteCount[e.id]} notes, not yet reviewed` : 'Not reviewed'} />
                </button>
              ))}
              {shown.length === 0 && <div className="muted" style={{ padding: '.6rem .85rem' }}>{q ? `No one matches “${q}”.` : 'Nobody in this list.'}</div>}
              <div className="legend" aria-label="Status key"><span><i className="st done" /> Reviewed</span><span><i className="st notes" /> Notes waiting</span><span><i className="st" /> Not started</span></div>
            </nav>

            <div className="col">
              <div className="row">
                <Avatar name={emp.name} size="lg" />
                <div>
                  <h1 style={{ fontSize: '1.4rem' }}>{emp.name}</h1>
                  <p className="muted">{done.has(empId) ? `Reviewed for ${monthLabel(month)}` : `Not reviewed yet for ${monthLabel(month)}`}</p>
                </div>
              </div>

              {last && (
                <section className="lastrev">
                  <div className="label">Last review · {monthLabel(last.month)}</div>
                  <div className="row" style={{ marginBottom: '.4rem' }}>
                    <span className={`chip ${tone(avg(last))}`}>{avg(last).toFixed(1)}</span>
                    <span className="muted">{DIMS.map(([k, l]) => `${l.split(' ')[0]} ${last[k]}`).join(' · ')}</span>
                  </div>
                  <p>{last.comment}</p>
                </section>
              )}

              <NotesCard employeeId={empId} month={month} notes={notes.filter((n) => n.employee_id === empId && n.noted_on.slice(0, 7) === month)} />
              {mounted && <ReviewForm key={`${empId}-${month}`} userId={me.id} emp={emp} month={month} reviews={reviews} notes={notes} goals={goals.filter((g) => g.employee_id === empId)} onSaved={onSaved} />}

              <details className="fold" style={{ marginTop: '-1.6rem' }}>
                <summary>All past reviews{history.length ? ` (${history.length})` : ''}</summary>
                <div className="past">
                  {history.length === 0 && <div className="empty">No reviews yet.</div>}
                  {history.map((r) => (
                    <div className="pr" key={r.id}>
                      <div className="row"><strong>{monthLabel(r.month)}</strong><span className="muted">{DIMS.map(([k, l]) => `${l.split(' ')[0]} ${r[k]}`).join(' / ')}</span><span className="spacer" /><span className="chip">{avg(r).toFixed(1)}</span></div>
                      <p>{r.comment}</p>
                    </div>
                  ))}
                </div>
              </details>
            </div>
          </div>
        </>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </Shell>
  );
}
