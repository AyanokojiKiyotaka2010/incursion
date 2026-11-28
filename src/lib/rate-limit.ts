/** Small in-memory sliding-window limiter. Per server instance, which is plenty to protect a free AI quota. */
export function createLimiter(max: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return {
    check(key: string, now: number = Date.now()): { ok: boolean; retryAfterMs: number } {
      const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
      if (recent.length >= max) {
        hits.set(key, recent);
        return { ok: false, retryAfterMs: Math.max(0, recent[0] + windowMs - now) };
      }
      recent.push(now);
      hits.set(key, recent);
      return { ok: true, retryAfterMs: 0 };
    },
  };
}
