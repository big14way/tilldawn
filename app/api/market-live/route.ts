import { judgeReading, offBeforeDawn } from '@/core/judge.ts';
import { batteryKwh, panelsW, readAd } from '@/core/read.ts';
import { fetchAd } from '@/lib/jiji.ts';
import { allow, apiKey } from '@/lib/limit.ts';
import { market } from '@/lib/market.ts';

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
  if (!allow(request, 40, COUNT)) return Response.json({ error: 'Too many requests. Try again in a few minutes.' }, { status: 429 });
  let key: string;
  try {
    key = apiKey();
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 500 });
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
              });
            } catch (err) {
              send({ type: 'ad', url, error: (err as Error).message.slice(0, 140), atMs: Math.round(performance.now() - started) });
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
