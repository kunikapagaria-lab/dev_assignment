'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { DIMS, Icon, dimTone } from '@/components/ScoreBars';
import { monthLabel, nextMonth } from '@/lib/dates';
import { goalsToEvaluate } from '@/lib/goals';
import { TTL, keyFor, load, remove, save } from '@/lib/localstore';

const STATUS_LABEL = { open: 'Pending', met: 'Met', partly: 'Partly met', missed: 'Missed' };

async function post(url, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await res.json();
  if (!res.ok) throw new Error(j.error || 'Request failed');
  return j;
}

export default function ReviewForm({ userId, emp, month, reviews, notes, goals, onSaved }) {
  const router = useRouter();
  const key = keyFor(userId, 'draft', emp.id, month); // per user, expires after a week
  const existing = reviews.find((r) => r.employee_id === emp.id && r.month.slice(0, 7) === month);
  const evalGoals = goalsToEvaluate(goals, month);
  const monthNotes = notes.filter((n) => n.employee_id === emp.id && n.noted_on.slice(0, 7) === month);

  // What is saved in the database (the baseline), and any unsaved draft found in this browser.
  const saved = {
    scores: existing ? { output_quality: existing.output_quality, attendance: existing.attendance, teamwork: existing.teamwork } : { output_quality: 0, attendance: 0, teamwork: 0 },
    comment: existing?.comment || '',
    updates: Object.fromEntries(evalGoals.map((g) => [g.id, { status: g.status, evidence: g.evidence }])),
    newGoals: goals.filter((g) => g.set_in_month.slice(0, 7) === month).map(({ title, measure, dimension }) => ({ title, measure, dimension })),
  };
  const [draft] = useState(() => load(key)); // rendered client-side only (see ManagerClient), so reading storage is safe
  const [scores, setScores] = useState(draft?.scores ?? saved.scores);
  const [comment, setComment] = useState(draft?.comment ?? saved.comment);
  const [updates, setUpdates] = useState({ ...saved.updates, ...(draft?.updates || {}) });
  const [newGoals, setNewGoals] = useState(draft?.newGoals ?? saved.newGoals);
  const [restored, setRestored] = useState(!!draft);
  const [ai, setAi] = useState(draft?.ai ?? null); // { evidence, flags, missing, applied }, kept with the draft
  const [proposal, setProposal] = useState(null); // AI output waiting for Apply / Keep mine
  const [why, setWhy] = useState({});
  const [goalsOpen, setGoalsOpen] = useState(evalGoals.length > 0 || newGoals.length > 0);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [sugg, setSugg] = useState(null);

  // Keep unsaved work: store a draft whenever the form differs from what is saved.
  const baseline = JSON.stringify(saved);
  useEffect(() => {
    const now = JSON.stringify({ scores, comment, updates: Object.fromEntries(Object.entries(updates).filter(([id]) => saved.updates[id])), newGoals });
    if (now === baseline) remove(key); else save(key, { scores, comment, updates, newGoals, ai }, TTL.draft);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scores, comment, updates, newGoals, ai]);

  const upd = (g) => updates[g.id] || { status: g.status, evidence: g.evidence };
  const complete = Object.values(scores).every((v) => v >= 1);
  const base = { employeeId: emp.id, month };
  const evidenceFor = (k) => ai?.evidence?.filter((e) => e.dimension === k) || [];
  const hasWork = Object.values(scores).some((v) => v >= 1) || comment.trim() !== '' || newGoals.some((g) => g.title || g.measure);

  function apply(j) {
    setScores(Object.fromEntries(Object.entries(j.scores).map(([k, v]) => [k, v ?? 0]))); setComment(j.comment); setNewGoals(j.new_goals); setGoalsOpen(true);
    setUpdates((u) => ({ ...u, ...Object.fromEntries(j.goal_updates.map((g) => [g.id, { status: g.status, evidence: g.evidence }])) }));
    setAi({ evidence: j.evidence, flags: j.flags, missing: j.missing || [], applied: true });
    setProposal(null);
  }
  async function assemble() {
    setBusy('assemble'); setError(''); setProposal(null);
    try {
      const j = await post('/api/ai/review', { ...base, mode: 'assemble' });
      if (hasWork) setProposal(j); else apply(j); // never overwrite existing work silently
    } catch (e) { setError(e.message); }
    setBusy('');
  }
  async function recheck() {
    setBusy('check'); setError('');
    try {
      const j = await post('/api/ai/review', { ...base, mode: 'check', comment, ...scores });
      setAi((a) => ({ evidence: a?.evidence || [], missing: a?.missing || [], flags: j.flags, applied: a?.applied }));
    } catch (e) { setError(e.message); }
    setBusy('');
  }
  async function rewrite(style) {
    setBusy(style); setError(''); setSugg(null);
    try {
      const j = await post('/api/ai/review', { ...base, mode: 'rewrite', style, comment, ...scores });
      setSugg({ ...j, style });
    } catch (e) { setError(e.message); }
    setBusy('');
  }
  function discardDraft() {
    remove(key);
    setScores(saved.scores); setComment(saved.comment); setUpdates(saved.updates); setNewGoals(saved.newGoals);
    setRestored(false); setAi(null); setProposal(null);
  }
  async function submit(e) {
    e.preventDefault(); setBusy('save'); setError('');
    try {
      await post('/api/reviews', { ...base, comment, ...scores, goal_updates: Object.entries(updates).map(([id, u]) => ({ id, ...u })), new_goals: newGoals });
      remove(key);
      setRestored(false); setAi(null);
      router.refresh();
      onSaved?.(!!existing);
    } catch (e) { setError(e.message); }
    setBusy('');
  }
  const setGoal = (i, patch) => setNewGoals((gs) => gs.map((g, j) => (j === i ? { ...g, ...patch } : g)));
  const thinking = busy === 'assemble' ? 'shimmer' : '';
  const goalSummary = [evalGoals.length && `${evalGoals.length} to judge`, `${newGoals.length} for ${monthLabel(nextMonth(month)).split(' ')[0]}`].filter(Boolean).join(', ');

  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '2.4rem' }}>
      <section>
        <div className="step">
          <span className="n">2</span><h2>Review</h2>
          <span className="spacer" />
          <button type="button" className="ai" disabled={!monthNotes.length || !!busy} onClick={assemble} title={monthNotes.length ? 'Proposes scores, a comment and goals from your notes. You review everything.' : 'Add at least one note first. The AI works from your observations.'}>
            <Icon name="sparkle" />{busy === 'assemble' ? 'Reading your notes…' : `Build from ${monthNotes.length} note${monthNotes.length === 1 ? '' : 's'}`}
          </button>
        </div>

        <p className="rubric">1 serious problem · 2 below expectations · 3 meets expectations · 4 strong · 5 exceptional</p>


        {restored && (
          <div className="flag info">
            <span className="grow">Restored your unsaved draft for {monthLabel(month)}.</span>
            <button type="button" className="link" onClick={discardDraft}>Discard</button>
          </div>
        )}

        {proposal && (
          <div className="sugg" style={{ marginBottom: '1rem' }}>
            <div className="label">AI proposal · you already have work in this form</div>
            <p><b>Scores:</b> {DIMS.map(([k, l]) => `${l} ${proposal.scores[k] ?? 'no evidence'}`).join(' · ')}</p>
            <p style={{ marginTop: '.4rem' }}>{proposal.comment}</p>
            {proposal.new_goals.length > 0 && (
              <div style={{ marginTop: '.6rem' }}>
                <div className="label" style={{ marginBottom: '.2rem' }}>Proposed goals</div>
                <ul className="plist">{proposal.new_goals.map((g, i) => <li key={i}><b>{g.title}</b> <span className="muted">{g.measure}</span></li>)}</ul>
              </div>
            )}
            {proposal.flags.length > 0 && (
              <div style={{ marginTop: '.6rem' }}>
                <div className="label" style={{ marginBottom: '.2rem' }}>Flags</div>
                <ul className="plist">{proposal.flags.map((f, i) => <li key={i}>{f.message}</li>)}</ul>
              </div>
            )}
            <div className="row" style={{ marginTop: '.8rem' }}>
              <button type="button" className="primary" onClick={() => apply(proposal)}>Replace my draft with this</button>
              <button type="button" className="ghost" onClick={() => setProposal(null)}>Keep mine</button>
            </div>
          </div>
        )}

        {ai?.applied && <div className="aitag"><Icon name="sparkle" /> AI draft: check the scores and comment before submitting. “Why?” quotes the notes behind each score; a score with no evidence is left for you to choose.</div>}
        {ai?.flags?.map((f, i) => (
          <div className="flag" key={i}>
            <span className="grow"><b>{f.type}:</b> {f.message}</span>
            <button type="button" className="x" title="Dismiss" onClick={() => setAi({ ...ai, flags: ai.flags.filter((_, j) => j !== i) })}>×</button>
          </div>
        ))}
        {ai && ai.flags?.length === 0 && <div className="flag ok">Nothing inconsistent spotted.</div>}

        <div className={thinking} style={{ margin: '1rem 0 1.4rem' }}>
          {DIMS.map(([k, label]) => (
            <div key={k}>
              <div className="srow">
                <span className="nm">{label}</span>
                <div className="dots" role="group" aria-label={label}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button type="button" key={n} aria-pressed={scores[k] === n} className={scores[k] === n ? `on ${dimTone(n)}` : ''} onClick={() => setScores({ ...scores, [k]: n })}>{n}</button>
                  ))}
                </div>
                <span className="spacer" />
                {evidenceFor(k).length > 0 && <button type="button" className="why" onClick={() => setWhy({ ...why, [k]: !why[k] })}>Why? {why[k] ? '⌃' : '⌄'}</button>}
              </div>
              {why[k] && evidenceFor(k).map((e, i) => (
                <div className="ev" key={i}>
                  {e.text}
                  {e.quotes?.map((q, j) => <blockquote key={j}><span>{q.date}</span> {q.note}</blockquote>)}
                </div>
              ))}
              {!scores[k] && ai?.missing?.includes(k) && <div className="ev none">No evidence in this month’s notes. Choose this score yourself.</div>}
            </div>
          ))}
        </div>

        <textarea className={thinking} value={comment} onChange={(e) => setComment(e.target.value)} required placeholder={`A few lines for ${emp.name.split(' ')[0]}`} aria-label="Comment" />
        <div className="row" style={{ marginTop: '.6rem' }}>
          <button type="button" className="ai" disabled={comment.trim().length < 5 || !!busy} onClick={() => rewrite('improve')} title={comment.trim().length < 5 ? 'Write a few words first' : 'Rewrite your draft more clearly'}>
            <Icon name="sparkle" />{busy === 'improve' ? 'Improving…' : 'Improve'}
          </button>
          <button type="button" className="ai" disabled={comment.trim().length < 5 || !!busy} onClick={() => rewrite('expand')} title={comment.trim().length < 5 ? 'Write a few words first' : 'Expand your draft using your notes'}>
            <Icon name="sparkle" />{busy === 'expand' ? 'Adding detail…' : 'Make detailed'}
          </button>
          <span className="muted">Works on what you&apos;ve written, with or without notes.</span>
        </div>
        {sugg && (
          <div className="sugg">
            <div className="label">{sugg.style === 'expand' ? 'AI draft: more detailed version' : 'AI draft: improved version'}</div>
            <p>{sugg.comment}</p>
            {sugg.note && <div className="flag" style={{ margin: '.6rem 0 0' }}>{sugg.note}</div>}
            <div className="row" style={{ marginTop: '.8rem' }}>
              <button type="button" className="primary" onClick={() => { setComment(sugg.comment); setSugg(null); }}>Use it</button>
              <button type="button" className="ghost" onClick={() => setSugg(null)}>Keep mine</button>
            </div>
          </div>
        )}
      </section>

      <section style={{ marginTop: '-1rem' }}>
        <button type="button" className="stepbtn" onClick={() => setGoalsOpen(!goalsOpen)} aria-expanded={goalsOpen}>
          <span className="step" style={{ margin: 0 }}><span className="n off">3</span><h2>Goals</h2></span>
          <span className="muted">{goalSummary}</span><span className="spacer" /><span className="muted">{goalsOpen ? '⌃' : '⌄'}</span>
        </button>
        {goalsOpen && (
          <div>
            {evalGoals.length > 0 && <div className="label" style={{ marginTop: '.4rem' }}>Last month&apos;s goals</div>}
            {evalGoals.map((g) => (
              <div className="goal" key={g.id}>
                <div className="row">
                  <div className="grow"><b style={{ fontWeight: 500 }}>{g.title}</b><div className="muted">{g.measure}</div></div>
                  <select style={{ width: 'auto' }} value={upd(g).status} onChange={(e) => setUpdates({ ...updates, [g.id]: { ...upd(g), status: e.target.value } })} aria-label={`Outcome of ${g.title}`}>
                    {Object.entries(STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </div>
                <input placeholder="Evidence (optional)" value={upd(g).evidence} onChange={(e) => setUpdates({ ...updates, [g.id]: { ...upd(g), evidence: e.target.value } })} style={{ marginTop: '.5rem' }} />
              </div>
            ))}
            <div className="label" style={{ marginTop: '1rem' }}>For {monthLabel(nextMonth(month))}: measurable, checked next review</div>
            {newGoals.map((g, i) => (
              <div className={`goal ${thinking}`} key={i}>
                <div className="row">
                  <input placeholder="Goal" value={g.title} onChange={(e) => setGoal(i, { title: e.target.value })} style={{ flex: 2 }} />
                  <select style={{ flex: 1 }} value={g.dimension} onChange={(e) => setGoal(i, { dimension: e.target.value })} aria-label="Goal area">
                    {DIMS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                  <button type="button" className="x" title="Remove goal" aria-label="Remove goal" onClick={() => setNewGoals(newGoals.filter((_, j) => j !== i))}>×</button>
                </div>
                <input placeholder="How success is measured (a number, count or yes/no)" value={g.measure} onChange={(e) => setGoal(i, { measure: e.target.value })} style={{ marginTop: '.5rem' }} />
              </div>
            ))}
            {newGoals.length < 3 && <button type="button" className="ghost" onClick={() => setNewGoals([...newGoals, { title: '', measure: '', dimension: 'output_quality' }])}>+ Add goal</button>}
          </div>
        )}
      </section>

      {error && <div className="err">{error}</div>}
      <div className="row" style={{ marginTop: '-.8rem' }}>
        <button className="primary" disabled={!complete || !comment.trim() || !!busy}>{busy === 'save' ? 'Saving…' : existing ? 'Update review' : 'Submit review'}</button>
        <button type="button" className="ai" disabled={!complete || !comment.trim() || !!busy} onClick={recheck} title={complete && comment.trim() ? 'Compare your scores, comment and history for contradictions' : 'Set all scores and write a comment first'}><Icon name="sparkle" />{busy === 'check' ? 'Checking…' : 'AI consistency check'}</button>
        {!complete ? <span className="muted">Set all three scores to submit</span> : !comment.trim() && <span className="muted">Write a comment to submit</span>}
      </div>
    </form>
  );
}
