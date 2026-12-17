'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginForm({ employees }) {
  const router = useRouter();
  const [username, setU] = useState('manager');
  const [password, setP] = useState('');
  const [error, setE] = useState('');
  const [busy, setB] = useState(false);

  async function signIn(u, p) {
    setB(true); setE('');
    const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: p }) });
    const j = await res.json();
    if (!res.ok) { setE(j.error); setB(false); return; }
    router.push(`/${j.role}`); router.refresh();
  }

  return (
    <div className="login">
      <form onSubmit={(e) => { e.preventDefault(); signIn(username, password); }}>
        <div className="brand"><span className="mark" />Check-ins</div>
        <h1>Sign in</h1>
        <p className="muted" style={{ marginTop: '-.5rem' }}>Monthly check-ins for a 20-person team: notes become evidence-backed reviews, goals and team patterns.</p>
        <select value={username} onChange={(e) => setU(e.target.value)} aria-label="User">
          <option value="manager">Maya Rao (Manager)</option>
          {employees.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        <input type="password" placeholder="Password" aria-label="Password" value={password} onChange={(e) => setP(e.target.value)} />
        {error && <div className="err">{error}</div>}
        <button className="primary" style={{ padding: '.8rem' }} disabled={busy}>Continue</button>
        <div className="muted">Try a demo:{' '}
          <button type="button" className="link" disabled={busy} onClick={() => signIn('manager', 'manager123')}>Demo: Manager</button>{' · '}
          <button type="button" className="link" disabled={busy} onClick={() => signIn('priya', 'welcome123')}>Demo: Employee (Priya)</button>
        </div>
        <div className="hint"><b>60-second tour:</b> sign in as the manager → Arjun → <i>Build from notes</i> → Radar → <i>Analyse</i>; then sign in as Priya to see the employee side.</div>
      </form>
    </div>
  );
}
