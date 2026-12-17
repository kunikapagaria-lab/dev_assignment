'use client';
import { useState } from 'react';
import { Icon } from '@/components/ScoreBars';
import { shiftMonth } from '@/lib/dates';

// A plain-language question box. Typed questions are read by the AI; the example buttons skip the AI entirely.
export default function AskRadar({ month, onOpen }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [answer, setAnswer] = useState(null); // { result } or { unsupported, message, suggestion }

  const examples = [
    ['Highest average', { operation: 'rank_average', month, order: 'highest' }],
    ['Lowest average', { operation: 'rank_average', month, order: 'lowest' }],
    ['Most improved', { operation: 'change', fromMonth: shiftMonth(month, -1), toMonth: month, direction: 'improved' }],
    ['Biggest decline', { operation: 'change', fromMonth: shiftMonth(month, -1), toMonth: month, direction: 'declined' }],
    ['Needs attention', { operation: 'attention', month }],
    ['Missed goals', { operation: 'missed_goals', month }],
    ['Not reviewed', { operation: 'not_reviewed', month }],
  ];

  async function ask(payload) {
    setBusy(true); setError(''); setAnswer(null);
    try {
      const res = await fetch('/api/ai/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ selectedMonth: month, ...payload }) });
      const j = await res.json();
      if (!res.ok) setError(j.error || 'Something went wrong.'); else setAnswer(j);
    } catch { setError('Could not reach the server.'); }
    setBusy(false);
  }
  const submit = (e) => { e.preventDefault(); if (text.trim().length >= 3 && !busy) ask({ question: text }); };
  const result = answer?.result;

  return (
    <section className="ask">
      <div className="askhead"><Icon name="sparkle" /><b>Ask Radar</b><span className="muted">Answers are calculated from your saved reviews</span></div>
      <form className="addrow" onSubmit={submit}>
        <input value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder="e.g. who improved most since September?" aria-label="Ask Radar a question" />
        <button className="askbtn" disabled={busy || text.trim().length < 3} title={text.trim().length < 3 ? 'Type a question first' : 'Answered from your saved reviews and goals'}><Icon name="sparkle" />{busy ? 'Asking…' : 'Ask'}</button>
      </form>
      <div className="tryrow"><span className="trylabel">Try</span>
      <div className="chips asks" role="group" aria-label="Example questions">
        {examples.map(([label, query]) => <button type="button" key={label} disabled={busy} onClick={() => { setText(''); ask({ query }); }}>{label}</button>)}
      </div></div>
      {error && <div className="err" style={{ marginTop: '.6rem' }}>{error}</div>}
      {answer?.unsupported && (
        <div className="flag info" style={{ marginTop: '.8rem' }}>
          <span className="grow">{answer.message}</span>
          {answer.suggestion && <button type="button" className="link" onClick={() => ask({ query: answer.suggestion.query })}>{answer.suggestion.label}</button>}
        </div>
      )}
      {result && (
        <div className="acard">
          <div className="atag">Answer</div>
          <div className="atitle">{result.interpreted}</div>
          <div className="muted">{result.coverage}</div>
          {result.rows.length > 0 && (
            <ol className="arows">
              {result.rows.map((r, i) => (
                <li key={`${r.employeeId}-${i}`}>
                  <div className="grow">
                    {r.name && onOpen && !/\d{4}$/.test(r.name) ? <button type="button" className="link" onClick={() => onOpen(r.employeeId)}>{r.name}</button> : <b>{r.name}</b>}
                    {r.detail && <div className="muted">{r.detail}</div>}
                  </div>
                  <span className="aval">{r.value}</span>
                </li>
              ))}
            </ol>
          )}
          {result.footnote && <p className="muted" style={{ marginTop: '.6rem' }}>{result.footnote}</p>}
        </div>
      )}
    </section>
  );
}
