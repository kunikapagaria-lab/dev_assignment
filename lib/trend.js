import { monthLabel } from './dates';

const DIMS = [['output_quality', 'Output quality'], ['attendance', 'Attendance'], ['teamwork', 'Teamwork']];

// Trend flags are computed here, never by the model, so every comparison names its real baseline.
// `scores` = the review being written; `history` = earlier reviews, newest first.
export function trendFlags(scores, history) {
  const last = history[0];
  if (!last) return [];
  const flags = [];
  for (const [k, label] of DIMS) {
    if (!Number.isInteger(scores[k])) continue; // no score yet (for example, no evidence in the notes)
    const chain = [scores[k]]; // newest -> oldest while strictly falling
    for (const r of history) {
      if (chain[chain.length - 1] < r[k]) chain.push(r[k]); else break;
    }
    const drops = chain.length - 1;
    const d = scores[k] - last[k];
    if (drops >= 2) {
      flags.push({ type: 'trend', message: `${label} has fallen ${drops} reviews in a row: ${[...chain].reverse().join(' → ')} (${monthLabel(history[drops - 1].month)} to now).` });
    } else if (Math.abs(d) >= 2) {
      flags.push({ type: 'trend', message: `${label} is ${scores[k]}, compared with ${last[k]} in ${monthLabel(last.month)}: a ${d < 0 ? 'drop' : 'rise'} of ${Math.abs(d)}.` });
    }
  }
  return flags;
}
