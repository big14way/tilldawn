import { readHousehold } from '@/core/household.ts';
import { loadsFor } from '@/core/loads.ts';
import { allow, apiKey, PER_WINDOW } from '@/lib/limit.ts';
import { isReaderError } from '@/lib/reader.ts';

export const runtime = 'nodejs';
export const maxDuration = 60;

/** Turns a household's own description of its appliances into loads. */
export async function POST(request: Request) {
  if (!allow(request, PER_WINDOW)) return Response.json({ error: 'Too many requests. Try again in a few minutes.' }, { status: 429 });
  let text = '';
  try {
    text = String((await request.json()).text ?? '').trim();
  } catch {
    return Response.json({ error: 'Send JSON with a "text" field.' }, { status: 400 });
  }
  if (text.length < 3) return Response.json({ error: 'Say what you want to run, for example "2 fans, a freezer and a TV".' }, { status: 400 });

  try {
    const { appliances, call } = await readHousehold(text.slice(0, 1500), { apiKey: apiKey() });
    return Response.json({ appliances, call, ...loadsFor(appliances) });
  } catch (err) {
    if (isReaderError(err)) {
      return Response.json({ error: 'The reader cannot be reached right now. Please try again later.' }, { status: 502 });
    }
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
