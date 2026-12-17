// Months are 'YYYY-MM' strings in the UI and first-of-month dates ('YYYY-MM-01') in the DB.
export const nextMonth = (m) => {
  const [y, mo] = m.split('-').map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
};
export const currentMonth = () => new Date().toISOString().slice(0, 7);
export const monthsBetween = (a, b) => {
  const [ya, ma] = a.split('-').map(Number), [yb, mb] = b.split('-').map(Number);
  return (yb - ya) * 12 + (mb - ma);
};
export const monthLabel = (m) => new Date(m.slice(0, 7) + '-01T00:00:00').toLocaleDateString('en', { month: 'long', year: 'numeric' });
export const shiftMonth = (m, delta) => {
  const [y, mo] = m.split('-').map(Number);
  const t = y * 12 + (mo - 1) + delta;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
};
