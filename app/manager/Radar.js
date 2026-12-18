'use client';
import { useEffect, useMemo, useState } from 'react';
import { DIMS, Delta, Icon, avg, dimTone } from '@/components/ScoreBars';
import { currentMonth, monthLabel, shiftMonth } from '@/lib/dates';
import MonthPicker from '@/components/MonthPicker';
import AskRadar from './AskRadar';
import { TTL, hashOf, keyFor, load, save } from '@/lib/localstore';

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export default function Radar({ userId, employees, reviews, goals, onOpen }) {
  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sort, setSort] = useState('name');

  // Saved AI results are reused while the underlying data hasn't changed.
  // Cached results are keyed to a hash of every review (scores and comment) and goal the analysis
  // can see, so editing anything invalidates them. They are per user and expire after a day.
  const signature = useMemo(() => {
    const upto = reviews.filter((r) => r.month.slice(0, 7) <= month).map((r) => [r.id, r.output_quality, r.attendance, r.teamwork, r.comment]);
    const gs = goals.filter((g) => g.set_in_month.slice(0, 7) <= month).map((g) => [g.id, g.status, g.due_month]);
    return hashOf(JSON.stringify([month, upto, gs]));
  }, [reviews, goals, month]);
  const cacheKey = keyFor(userId, 'radar', month);
  useEffect(() => {
    const c = load(cacheKey);
    setData(c?.sig === signature ? c.data : null); // eslint-disable-line react-hooks/set-state-in-effect
  }, [cacheKey, signature]);

  const pickMonth = (m) => { setMonth(m); setData(null); setError(''); };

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
    // Compare like with like: only people reviewed in both months.
    const both = inMonth.map((c) => ({ c, p: prevMonthReviews.find((p) => p.employee_id === c.employee_id) })).filter((x) => x.p);
    const sameDelta = both.length ? mean(both.map((x) => avg(x.c) - avg(x.p))) : null;
    return {
      rows, reviewed: inMonth.length, teamAvg, teamDelta: sameDelta, comparable: both.length,
      goalsMet: judged.filter((g) => g.status === 'met').length, goalsJudged: judged.length,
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
    if (!res.ok) setError(j.error); else { setData(j); if (j.source === 'ai') save(cacheKey, { sig: signature, data: j }, TTL.radar); }
    setBusy(false);
  }

  return (
    <div className="col wide">
      <div>
        <div className="monthnav">
          <MonthPicker value={month} max={currentMonth()} onChange={pickMonth} />
          {month !== currentMonth() && <button type="button" className="link" style={{ marginLeft: '.6rem' }} onClick={() => pickMonth(currentMonth())}>Back to this month</button>}
        </div>
        <p className="muted" style={{ marginTop: '.5rem', display: 'flex', gap: '.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <span>Team · {stats.reviewed} of {employees.length} reviewed</span>
          {stats.teamAvg !== null && <><span>· average {stats.teamAvg.toFixed(1)} among those reviewed</span>{stats.comparable > 0 && <Delta d={stats.teamDelta} label={` vs last month (same ${stats.comparable} people)`} />}</>}
          {stats.goalsJudged > 0 && stats.reviewed > 0 && <span>· {stats.goalsMet} of {stats.goalsJudged} goals due so far were met</span>}
        </p>
      </div>

      <div className="twocol">
        <div className="heat">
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
          <AskRadar month={month} onOpen={onOpen} />
          <hr className="sep" />
          <div className="row" style={{ paddingBottom: '.9rem' }}>
            <h2 className="sechead"><Icon name="sparkle" />AI insights <span className="muted">· {monthLabel(month)}</span></h2><span className="spacer" />
            <button className="ai" onClick={run} disabled={busy || stats.reviewed === 0} title={stats.reviewed === 0 ? 'No reviews to analyse in this month' : ''}><Icon name="sparkle" />{busy ? 'Analysing…' : data ? 'Refresh' : 'Analyse'}</button>
          </div>
          {error && <div className="err">{error}</div>}
          {busy && <div className="shimmer" style={{ height: 120, background: 'var(--line)' }} />}
          {!data && !busy && !error && <div className="ins"><span className="muted">Analyse ranks who needs attention.</span></div>}
          {data && (
            <>
              {data.source === 'rules' && <div className="flag info">{data.notice}</div>}
              <p style={{ paddingBottom: '1rem', color: 'var(--ink2)' }}>{data.summary}</p>
              {data.totalFindings > data.attention.length && <p className="muted" style={{ paddingBottom: '.6rem' }}>Showing {data.attention.length} of {data.totalFindings} findings, most important first.</p>}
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
