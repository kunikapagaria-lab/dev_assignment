'use client';
import { useEffect, useRef, useState } from 'react';
import { monthLabel } from '@/lib/dates';

const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const CalendarIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" />
  </svg>
);

// The month headline. Click it to open a year/month grid and jump straight to any month up to `max`.
export default function MonthPicker({ value, max, onChange }) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(Number(value.slice(0, 4)));
  const ref = useRef(null);
  const maxYear = Number(max.slice(0, 4));

  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const toggle = () => { setYear(Number(value.slice(0, 4))); setOpen((o) => !o); };
  const pick = (m) => { onChange(`${year}-${String(m + 1).padStart(2, '0')}`); setOpen(false); };

  return (
    <div className="mpicker" ref={ref}>
      <h1>
        <button type="button" className="monthbtn" onClick={toggle} aria-haspopup="dialog" aria-expanded={open} title="Choose a month">
          {monthLabel(value)}<CalendarIcon />
        </button>
      </h1>
      {open && (
        <div className="mpop" role="dialog" aria-label="Choose a month">
          <div className="myear">
            <button type="button" className="ghost" aria-label="Previous year" disabled={year <= maxYear - 5} onClick={() => setYear(year - 1)}>‹</button>
            <b>{year}</b>
            <button type="button" className="ghost" aria-label="Next year" disabled={year >= maxYear} onClick={() => setYear(year + 1)}>›</button>
          </div>
          <div className="mgrid">
            {NAMES.map((n, i) => {
              const id = `${year}-${String(i + 1).padStart(2, '0')}`;
              return <button type="button" key={n} disabled={id > max} className={id === value ? 'on' : ''} onClick={() => pick(i)}>{n}</button>;
            })}
          </div>
        </div>
      )}
    </div>
  );
}
