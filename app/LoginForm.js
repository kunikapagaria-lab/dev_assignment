'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

const Spinner = () => <span className="spin" aria-hidden />;

export default function LoginForm({ employees }) {
  const router = useRouter();
  const [username, setU] = useState('manager');
  const [password, setP] = useState('');
  const [error, setE] = useState('');
  // Which control started the sign-in ('form', 'manager' or 'priya'). It stays set after success,
  // so the page keeps showing progress until the next page has loaded.
  const [busy, setB] = useState('');

  async function signIn(u, p, from) {
    setB(from); setE('');
    try {
      const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: p }) });
      const j = await res.json();
      if (!res.ok) { setE(j.error); setB(''); return; }
      router.push(`/${j.role}`); router.refresh();
    } catch {
      setE('Could not reach the server. Check your connection and try again.'); setB('');
    }
  }

  return (
    <div className="login">
      <form onSubmit={(e) => { e.preventDefault(); signIn(username, password, 'form'); }} aria-busy={!!busy}>
        <div className="brand"><span className="mark" />Check-ins</div>
        <h1>Sign in</h1>
        <p className="muted" style={{ marginTop: '-.5rem' }}>Monthly check-ins for a 20-person team: notes become evidence-backed reviews, goals and team patterns.</p>
        <select value={username} onChange={(e) => setU(e.target.value)} aria-label="User" disabled={!!busy}>
          <option value="manager">Maya Rao (Manager)</option>
          {employees.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        <input type="password" placeholder="Password" aria-label="Password" value={password} onChange={(e) => setP(e.target.value)} disabled={!!busy} />
        {error && <div className="err">{error}</div>}
        <button className="primary signin" style={{ padding: '.8rem' }} disabled={!!busy}>{busy === 'form' ? <><Spinner />Signing in…</> : 'Continue'}</button>
        <div className="muted">Try a demo:{' '}
          <button type="button" className={`link ${busy === 'manager' ? 'working' : ''}`} disabled={!!busy} onClick={() => signIn('manager', 'manager123', 'manager')}>{busy === 'manager' ? <><Spinner />Signing in…</> : 'Demo: Manager (Maya)'}</button>{' · '}
          <button type="button" className={`link ${busy === 'priya' ? 'working' : ''}`} disabled={!!busy} onClick={() => signIn('priya', 'welcome123', 'priya')}>{busy === 'priya' ? <><Spinner />Signing in…</> : 'Demo: Employee (Priya)'}</button>
        </div>
        <div className="muted" role="status" aria-live="polite">{busy ? 'Signing in… this can take a few seconds.' : ''}</div>
      </form>
    </div>
  );
}
