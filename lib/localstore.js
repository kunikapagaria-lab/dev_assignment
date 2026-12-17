// Browser storage for drafts and cached AI results. Every key is scoped to the signed-in
// user and expires, and everything is wiped on logout, so review text does not linger
// on a shared computer.
const PREFIX = 'ci:';
const DAY = 24 * 60 * 60 * 1000;
export const TTL = { draft: 7 * DAY, radar: DAY };

export const keyFor = (userId, kind, ...parts) => `${PREFIX}${userId}:${kind}:${parts.join(':')}`;

export function save(key, value, ttl) {
  try { localStorage.setItem(key, JSON.stringify({ exp: Date.now() + ttl, v: value })); } catch {}
}
export function load(key) {
  try {
    const item = JSON.parse(localStorage.getItem(key));
    if (!item || item.exp < Date.now()) { localStorage.removeItem(key); return null; }
    return item.v;
  } catch { return null; }
}
export function remove(key) { try { localStorage.removeItem(key); } catch {} }

// Everything this app stored, including keys written by earlier versions.
export function clearAll() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(PREFIX) || k.startsWith('draft:') || k.startsWith('radar:')).forEach((k) => localStorage.removeItem(k));
  } catch {}
}

// Small string hash, enough to notice that any saved review or goal changed.
export function hashOf(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
