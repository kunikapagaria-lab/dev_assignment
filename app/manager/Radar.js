'use client';
import { useEffect, useMemo, useState } from 'react';
import { DIMS, Delta, Icon, avg, dimTone } from '@/components/ScoreBars';
import { currentMonth, monthLabel, shiftMonth } from '@/lib/dates';

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export default function Radar({ employees, reviews, goals, onOpen }) {
  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sort, setSort] = useState('name');

  // Saved AI results are reused while the underlying data hasn't changed.
  const signature = useMemo(() => {
    const upto = reviews.filter((r) => r.month.slice(0, 7) <= month);
    return `${month}:${upto.length}:${upto.map((r) => r.id).sort().slice(-5).join(',')}:${goals.filter((g) => g.status !== 'open').length}`;
  }, [reviews, goals, month]);
  const cacheKey = `radar:${month}`;
  useEffect(() => {
    let hit = null;
    try { const c = JSON.parse(localStorage.getItem(cacheKey)); if (c?.sig === signature) hit = c.data; } catch {}
    setData(hit); // eslint-disable-line react-hooks/set-state-in-effect
  }, [cacheKey, signature]);

  const go = (d) => { setMonth((m) => shiftMonth(m, d)); setData(null); setError(''); };

  const stats = useMemo(() => {
    const m = (r) => r.month.slice(0, 7);
    const inMonth = reviews.filter((r) => m(r) === month);
    const prevMonthReviews = reviews.filter((r) => m(r) === shiftMonth(month, -1));
    const judged = goals.filter((g) => g.status !== 'open' && g.due_month.slice(0, 7) <= month); // goals whose outcome was due by this month
    const rows = employees.map((e) => {
      const rs = reviews.filter((r) => r.employee_id === e.id).sort((a, b) => b.month.localeCompare(a.month));
      const cur = rs.find((r) => m(r) === month);
      const prev = rs.find((r) => m(r) < month);
      return { e, cur, prev, delta: cur && prev ? avg(cur) - avg(prev) : null, gap: !!(prev && m(prev) !== shiftMonth(month, -1)) };
    });
    const teamAvg = mean(inMonth.map(avg));
    const prevAvg = mean(prevMonthReviews.map(avg));
    return {
      rows, reviewed: inMonth.length, teamAvg, teamDelta: teamAvg !== null && prevAvg !== null ? teamAvg - prevAvg : null,
      metRate: judged.length ? Math.round((judged.filter((g) => g.status === 'met').length / judged.length) * 100) : null,
      pending: rows.filter((r) => !r.cur).map((r) => r.e.name.split(' ')[0]),
    };
  }, [reviews, goals, employees, month]);

  const rows = useMemo(() => {
    const list = [...stats.rows];
    const by = {
      name: (a, b) => a.e.name.localeCompare(b.e.name),
      lowest: (a, b) => (a.cur ? avg(a.cur) : 99) - (b.cur ? avg(b.cur) : 99),
      drop: (a, b) => (a.delta ?? 99) - (b.delta ?? 99),
      unreviewed: (a, b) => Number(!!a.cur) - Number(!!b.cur) || a.e.name.localeCompare(b.e.name),
    };
    return list.sort(by[sort]);
  }, [stats.rows, sort]);

  async function run() {
    setBusy(true); setError('');
    const res = await fetch('/api/ai/radar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ month }) });
    const j = await res.json();
    if (!res.ok) setError(j.error); else { setData(j); try { if (j.source === 'ai') localStorage.setItem(cacheKey, JSON.stringify({ sig: signature, data: j })); } catch {} }
    setBusy(false);
  }

  return (
    <div className="col wide">
      <div>
        <div className="monthnav">
          <button type="button" className="ghost" aria-label="Previous month" onClick={() => go(-1)}>‹</button>
          <h1>{monthLabel(month)}</h1>
          <button type="button" className="ghost" aria-label="Next month" disabled={month >= currentMonth()} onClick={() => go(1)}>›</button>
          {month !== currentMonth() && <button type="button" className="link" style={{ marginLeft: '.6rem' }} onClick={() => { setMonth(currentMonth()); setData(null); }}>Back to this month</button>}
        </div>
        <p className="muted" style={{ marginTop: '.5rem', display: 'flex', gap: '.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <span>Team · {stats.reviewed} of {employees.length} reviewed</span>
          {stats.teamAvg !== null && <><span>· average {stats.teamAvg.toFixed(1)}</span><Delta d={stats.teamDelta} label=" vs last month" /></>}
          {stats.metRate !== null && stats.reviewed > 0 && <span>· {stats.metRate}% of goals due so far were met</span>}
        </p>
      </div>

      <div className="twocol">
        <div className="heat">
          <div className="row" style={{ paddingBottom: '.6rem' }}><label className="muted" htmlFor="rsort">Sort by</label><select id="rsort" style={{ width: 'auto' }} value={sort} onChange={(e) => setSort(e.target.value)}><option value="name">Name</option><option value="lowest">Lowest average</option><option value="drop">Biggest drop</option><option value="unreviewed">Not reviewed first</option></select></div>
          <div className="row" style={{ paddingBottom: '.6rem' }}><label className="muted" htmlFor="rsort">Sort by</label><select id="rsort" style={{ width: 'auto' }} value={sort} onChange={(e) => setSort(e.target.value)}><option value="name">Name</option><option value="lowest">Lowest average</option><option value="drop">Biggest drop</option><option value="unreviewed">Not reviewed first</option></select></div>
          <div className="hrow head"><span>Scores</span>{DIMS.map(([k, l]) => <span key={k}>{l.split(' ')[0]}</span>)}<span>Avg</span></div>
          {stats.reviewed === 0 && <div className="emptybox" style={{ margin: '.4rem 0' }}>No reviews saved for {monthLabel(month)} yet.</div>}
          {rows.map(({ e, cur, delta, prev, gap }) => (
            <div className="hrow" key={e.id}>
              <button className="who2" onClick={() => onOpen(e.id)}>{e.name}</button>
              {DIMS.map(([k]) => <span key={k} className={`cell ${cur ? dimTone(cur[k]) : ''}`}>{cur ? cur[k] : '–'}</span>)}
              <span className="avgc" title={prev ? `Change since ${monthLabel(prev.month)}` : ''}>{cur ? avg(cur).toFixed(1) : ''}<Delta d={delta} label={gap ? ` vs ${monthLabel(prev.month).slice(0, 3)}` : ''} /></span>
            </div>
          ))}
        </div>

        <div>
          <div className="row" style={{ paddingBottom: '.9rem' }}>
            <span className="muted">Insights · {monthLabel(month)}</span><span className="spacer" />
            <button className="ai" onClick={run} disabled={busy || stats.reviewed === 0} title={stats.reviewed === 0 ? 'No reviews to analyse in this month' : ''}><Icon name="sparkle" />{busy ? 'Analysing…' : data ? 'Refresh' : 'Analyse'}</button>
          </div>
          {error && <div className="err">{error}</div>}
          {busy && <div className="shimmer" style={{ height: 120, background: 'var(--line)' }} />}
          {!data && !busy && !error && <div className="ins"><span className="muted">Analyse reads every review, note and goal up to this month and points out trends and who needs attention.</span></div>}
          {data && (
            <>
              {data.source === 'rules' && <div className="flag info">{data.notice}</div>}
              <p style={{ paddingBottom: '1rem', color: 'var(--ink2)' }}>{data.summary}</p>
              {data.attention.length === 0 && <div className="ins"><span className="muted">Nothing needs special attention this month.</span></div>}
              {data.attention.map((a, i) => (
                <div className="ins" key={i}>
                  <span className={`d ${a.severity}`} />
                  <div className="grow"><b style={{ fontWeight: 600 }}>{a.name}</b> <span className={`sev ${a.severity}`}>{{ high: 'Needs attention', medium: 'Worth a look', positive: 'Doing well' }[a.severity]}</span><p>{a.insight}</p><p style={{ color: 'var(--mute)', marginTop: '.25rem' }}>{a.action}</p></div>
                  <button className="link" onClick={() => onOpen(a.employeeId)}>Open →</button>
                </div>
              ))}
              {data.calibration.map((c, i) => <div className="ins" key={i}><span className="d" style={{ background: 'var(--line2)' }} /><p>{c}</p></div>)}
            </>
          )}
          {stats.pending.length > 0 && <div className="ins muted">Not reviewed in {monthLabel(month).split(' ')[0]}: {stats.pending.join(', ')}</div>}
        </div>
      </div>
    </div>
  );
}
