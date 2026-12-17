'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function NotesCard({ employeeId, month, notes }) {
  const router = useRouter();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function add(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true); setError('');
    const res = await fetch('/api/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ employeeId, month, note: text }) });
    if (!res.ok) setError((await res.json()).error); else { setText(''); router.refresh(); }
    setBusy(false);
  }
  async function remove(id) {
    await fetch(`/api/notes?id=${id}`, { method: 'DELETE' });
    router.refresh();
  }

  return (
    <section>
      <div className="step"><span className="n">1</span><h2>Notes</h2></div>
      <form className="addrow" onSubmit={add}>
        <input value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder="What did you notice this month?" aria-label="New note" />
        <button className="primary" disabled={busy || !text.trim()}>Add</button>
      </form>
      {error && <div className="err" style={{ marginTop: '.5rem' }}>{error}</div>}
      {notes.length > 0 && (
        <ul className="notes">
          {notes.map((n) => (
            <li key={n.id}>
              <span className="dt">{new Date(n.noted_on + 'T00:00:00').toLocaleDateString('en', { day: 'numeric', month: 'short' })}</span>
              <span className="grow">{n.note}</span>
              <button className="x" title="Delete note" onClick={() => remove(n.id)}>×</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
