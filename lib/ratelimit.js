// Small in-memory sliding-window limiter. On serverless each instance keeps its own counts,
// so this is basic abuse protection, not a hard guarantee.
const hits = new Map();

export function rateLimit(key, max, windowMs, now = Date.now()) {
  const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return { ok: false, retryAfter: Math.ceil((windowMs - (now - recent[0])) / 1000) };
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > windowMs) hits.delete(k);
  return { ok: true };
}

export const clientIp = (req) => (req.headers.get('x-forwarded-for') || 'local').split(',')[0].trim();
