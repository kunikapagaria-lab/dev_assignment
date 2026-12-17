'use client';
import { useRouter } from 'next/navigation';
import { Avatar } from './ScoreBars';
import { clearAll } from '@/lib/localstore';

export default function Shell({ name, items = [], active, onSelect, onProfile, children }) {
  const router = useRouter();
  const who = <><span className="nm">{name}</span><Avatar name={name} /></>;
  return (
    <>
      <header className="top">
        <div className="l">
          <div className="brand"><span className="mark" />Check-ins</div>
          <nav className="tabs">
            {items.map((it) => <button key={it.key} className={active === it.key ? 'on' : ''} onClick={() => onSelect?.(it.key)}>{it.label}</button>)}
          </nav>
          {onProfile && <button className={`whobtn ${active === 'profile' ? 'on' : ''}`} onClick={onProfile} title="Your profile">{who}</button>}
        </div>
        <div className="r">
          {!onProfile && who}
          <button className="ghost logout" onClick={async () => { await fetch('/api/logout', { method: 'POST' }); clearAll(); router.push('/'); router.refresh(); }}>Log out</button>
        </div>
      </header>
      <main className="page">{children}</main>
    </>
  );
}
