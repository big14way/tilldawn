import { judgeReading } from '@/core/judge.ts';
import { readAd } from '@/core/read.ts';
import { fetchAd, isJijiAdUrl } from '@/lib/jiji.ts';
import { allow, apiKey, PER_WINDOW } from '@/lib/limit.ts';
import { isReaderError } from '@/lib/reader.ts';
import { storedRead, STORED_ON } from '@/lib/stored.ts';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_CHARS = 6000;

/** Reads one ad or quote (pasted text, or a link to a Jiji.ng ad) and runs it on its own promised appliances. */
export async function POST(request: Request) {
  if (!allow(request, PER_WINDOW)) return Response.json({ error: 'Too many requests. Try again in a few minutes.' }, { status: 429 });
  let input = '';
  try {
    input = String((await request.json()).text ?? '').trim();
  } catch {
    return Response.json({ error: 'Send JSON with a "text" field.' }, { status: 400 });
  }
  if (input.length < 20) return Response.json({ error: 'Paste the ad or quote text, or a link to a Jiji.ng ad.' }, { status: 400 });

  try {
    let text = input;
    let source: { url: string; title: string; priceNgn: number | null; place: string | null; savedOn: string | null } | null = null;
    if (isJijiAdUrl(input)) {
      const ad = await fetchAd(input);
      text = `${ad.title}. ${ad.text}`;
      source = { url: ad.url, title: ad.title, priceNgn: ad.priceNgn, place: ad.place, savedOn: ad.savedOn ?? null };
    }
    try {
      const { reading, flags, call } = await readAd(text.slice(0, MAX_CHARS), { apiKey: apiKey() });
      return Response.json({ source, reading, flags, call, ...judgeReading(reading), storedOn: null });
    } catch (err) {
      const stored = source ? storedRead(source.url) : null;
      if (stored) {
        return Response.json({ source, reading: stored.reading, flags: stored.flags, call: stored.call, ...judgeReading(stored.reading), storedOn: STORED_ON });
      }
      throw err;
    }
  } catch (err) {
    if (isReaderError(err)) {
      return Response.json(
        { error: 'The reader cannot be reached right now. Links to the 70 listed ads still work from saved readings; pasted text needs the reader, so please try again later.' },
        { status: 502 },
      );
    }
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
