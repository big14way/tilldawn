import { judgeReading, offBeforeDawn } from '@/core/judge.ts';
import { batteryKwh, panelsW, readAd } from '@/core/read.ts';
import { fetchAd } from '@/lib/jiji.ts';
import { allow, apiKey, PER_WINDOW } from '@/lib/limit.ts';
import { market } from '@/lib/market.ts';
import { storedRead, STORED_ON } from '@/lib/stored.ts';

export const runtime = 'nodejs';
export const maxDuration = 60;

const COUNT = 12;
const PARALLEL = 6;

/**
 * Takes a dozen of the listed ads, fetches each from Jiji.ng again (or, where Jiji refuses this server,
 * uses the server's copy from the day they were collected), reads each one with Fireworks Nexus, and
 * streams one JSON line per ad as it finishes, so the page can show the reading happen.
 */
export async function POST(request: Request) {
  if (!allow(request, PER_WINDOW, COUNT)) return Response.json({ error: 'Too many requests. Try again in a few minutes.' }, { status: 429 });
  let key: string | null = null;
  try {
    key = apiKey();
  } catch {
    key = null;
  }
  const pool = market.ads.filter((a) => a.result);
  const urls = [...pool].sort(() => Math.random() - 0.5).slice(0, COUNT).map((a) => a.url);
  const encoder = new TextEncoder();
  const started = performance.now();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (row: unknown) => controller.enqueue(encoder.encode(JSON.stringify(row) + '\n'));
      send({ type: 'start', count: urls.length, parallel: PARALLEL });
      const queue = [...urls];
      await Promise.all(
        Array.from({ length: PARALLEL }, async () => {
          for (let url = queue.shift(); url; url = queue.shift()) {
            try {
              if (key === null) throw new Error('FIREWORKS_API_KEY is not set on the server.');
              const ad = await fetchAd(url);
              const { reading, flags, call } = await readAd(`${ad.title}. ${ad.text}`.slice(0, 6000), { apiKey: key });
              const j = judgeReading(reading);
              send({
                type: 'ad',
                url,
                savedOn: ad.savedOn ?? null,
                place: ad.place,
                priceNgn: ad.priceNgn,
                model: call.model,
                ms: call.ms,
                tokensPerSecond: call.tokensPerSecond,
                inverter: reading.inverter.value !== null ? `${reading.inverter.value} ${reading.inverter.unit ?? ''}`.trim() : null,
                batteryKwh: batteryKwh(reading),
                panelsW: panelsW(reading),
                appliances: reading.appliances.length,
                flags: flags.length,
                verdict: j.result ? j.result.verdict : 'no-appliances',
                offAt: j.result?.offAt ?? null,
                offBeforeDawn: j.result ? offBeforeDawn(j.result) : false,
                atMs: Math.round(performance.now() - started),
                storedOn: null,
              });
            } catch (err) {
              const stored = storedRead(url);
              if (stored) {
                const j = judgeReading(stored.reading);
                const listed = market.ads.find((a) => a.url === url);
                send({
                  type: 'ad',
                  url,
                  savedOn: null,
                  place: listed?.place ?? null,
                  priceNgn: listed?.priceNgn ?? null,
                  model: stored.call.model,
                  ms: stored.call.ms,
                  tokensPerSecond: stored.call.tokensPerSecond,
                  inverter: stored.reading.inverter.value !== null ? `${stored.reading.inverter.value} ${stored.reading.inverter.unit ?? ''}`.trim() : null,
                  batteryKwh: batteryKwh(stored.reading),
                  panelsW: panelsW(stored.reading),
                  appliances: stored.reading.appliances.length,
                  flags: stored.flags.length,
                  verdict: j.result ? j.result.verdict : 'no-appliances',
                  offAt: j.result?.offAt ?? null,
                  offBeforeDawn: j.result ? offBeforeDawn(j.result) : false,
                  atMs: Math.round(performance.now() - started),
                  storedOn: STORED_ON,
                });
              } else {
                send({ type: 'ad', url, error: (err as Error).message.slice(0, 140), atMs: Math.round(performance.now() - started) });
              }
            }
          }
        }),
      );
      send({ type: 'done', ms: Math.round(performance.now() - started) });
      controller.close();
    },
  });
  return new Response(stream, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' } });
}
