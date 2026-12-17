export { monthLabel } from '@/lib/dates';

export const DIMS = [
  ['output_quality', 'Output quality'],
  ['attendance', 'Attendance'],
  ['teamwork', 'Teamwork'],
];
export const avg = (r) => (r.output_quality + r.attendance + r.teamwork) / 3;
export const tone = (n) => (n >= 3.75 ? 'hi' : n <= 2.25 ? 'lo' : '');
export const dimTone = (n) => (n >= 4 ? 'hi' : n <= 2 ? 'lo' : 'mid');

const PAIRS = [['#e9e8fb', '#4f46e5'], ['#fbe6d6', '#b4541a'], ['#dff3ee', '#1f7a67'], ['#fbe3ee', '#b02a63'], ['#e5eefb', '#2a5fb0'], ['#f3ecd6', '#8a6a10']];
export function Avatar({ name, size = '' }) {
  const initials = name.split(' ').map((w) => w[0]).slice(0, 2).join('');
  const [bg, fg] = PAIRS[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % PAIRS.length];
  return <span className={`avatar ${size}`} style={{ background: bg, color: fg }}>{initials}</span>;
}

export function Delta({ d, label = '' }) {
  if (!d || Math.abs(d) < 0.05) return null;
  return <span className={`delta ${d > 0 ? 'up' : 'down'}`}>{d > 0 ? '↑' : '↓'} {Math.abs(Math.round(d * 10) / 10)}{label}</span>;
}

export function Icon({ name }) {
  if (name === 'sparkle') return <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8z" /></svg>;
  return null;
}
