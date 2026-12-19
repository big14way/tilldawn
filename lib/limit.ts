// A small per-address limit so one visitor cannot spend the whole model allowance.
// It lives in memory, so it resets when the server restarts; that is enough for a demo.

const WINDOW_MS = 10 * 60 * 1000;
const hits = new Map<string, number[]>();

export function allow(request: Request, perWindow: number, cost = 1): boolean {
  const who = (request.headers.get('x-forwarded-for') ?? 'local').split(',')[0].trim();
  const now = Date.now();
  const recent = (hits.get(who) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length + cost > perWindow) {
    hits.set(who, recent);
    return false;
  }
  for (let i = 0; i < cost; i++) recent.push(now);
  hits.set(who, recent);
  return true;
}

export const apiKey = (): string => {
  const key = process.env.FIREWORKS_API_KEY;
  if (!key) throw new Error('FIREWORKS_API_KEY is not set on the server.');
  return key;
};
