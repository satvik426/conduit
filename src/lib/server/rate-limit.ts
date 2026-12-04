import "server-only";

// In-memory sliding window. Good enough for a single-instance demo deployment;
// swap for Redis / Upstash when running multiple instances.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_RUNS = Number(process.env.CONDUIT_MAX_RUNS_PER_10_MIN ?? 20);
const hits = new Map<string, number[]>();

export function allowRequest(key: string): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_RUNS) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  return true;
}
