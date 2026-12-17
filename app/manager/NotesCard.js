'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function NotesCard({ employeeId, month, notes }) {
  const router = useRouter();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // { id, text }
  const [confirming, setConfirming] = useState(null); // id

  async function add(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true); setError('');
    const res = await fetch('/api/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ employeeId, month, note: text }) });
    if (!res.ok) setError((await res.json()).error); else { setText(''); router.refresh(); }
    setBusy(false);
  }
  async function remove(id) {
    const res = await fetch(`/api/notes?id=${id}`, { method: 'DELETE' });
    setConfirming(null);
    if (!res.ok) setError((await res.json().catch(() => ({}))).error || 'Could not delete the note.'); else router.refresh();
  }
  async function saveEdit(e) {
    e.preventDefault();
    if (!editing.text.trim()) return;
    setError('');
    const res = await fetch('/api/notes', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: editing.id, note: editing.text }) });
    if (!res.ok) { setError((await res.json().catch(() => ({}))).error || 'Could not save the note.'); return; }
    setEditing(null); router.refresh();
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
              {editing?.id === n.id ? (
                <form className="grow addrow" onSubmit={saveEdit}>
                  <input autoFocus value={editing.text} maxLength={500} onChange={(e) => setEditing({ ...editing, text: e.target.value })} aria-label="Edit note" onKeyDown={(e) => e.key === 'Escape' && setEditing(null)} />
                  <button className="primary" disabled={!editing.text.trim()}>Save</button>
                  <button type="button" className="ghost" onClick={() => setEditing(null)}>Cancel</button>
                </form>
              ) : confirming === n.id ? (
                <>
                  <span className="grow muted">Delete this note?</span>
                  <button type="button" className="link danger" onClick={() => remove(n.id)}>Delete</button>
                  <button type="button" className="ghost" onClick={() => setConfirming(null)}>Keep</button>
                </>
              ) : (
                <>
                  <span className="grow">{n.note}</span>
                  <button type="button" className="ghost sm" onClick={() => setEditing({ id: n.id, text: n.note })}>Edit</button>
                  <button type="button" className="x" title="Delete note" aria-label="Delete note" onClick={() => setConfirming(n.id)}>×</button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
