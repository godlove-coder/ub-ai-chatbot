// Small in-memory limiter (per server instance). Enough to stop accidental floods from visitors.
const hits = new Map<string, number[]>();

export function allow(key: string, max = 20, windowMs = 60_000): boolean {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) { hits.set(key, list); return false; }
  list.push(now);
  hits.set(key, list);
  return true;
}
