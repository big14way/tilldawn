// Turns a household's own words ("2 standing fans all night, small freezer, TV till 11, I iron in the morning")
// into appliances the table in loads.ts can run. The model reads the sentence; the watts come from the table,
// except for appliances the table does not know, where the model's estimate is used and marked as such.

import { ask, extractJson, type AskOptions, type CallInfo } from './nexus.ts';
import type { Appliance } from './loads.ts';

export const HOUSEHOLD_PROMPT = `You turn a Nigerian household's description of what they want to run on solar into a JSON list of appliances.

Return one JSON object, with no text around it, in exactly this shape:
{ "appliances": [ { "name": string, "count": number, "size": string|null,
                    "watts": number|null, "from": number|null, "to": number|null } ] }

Rules:
- One entry per kind of appliance. "count" is 1 unless a number is given ("two fans" is 2).
- "name" is a plain singular English name: "fan", "standing fan", "television", "freezer", "small freezer",
  "deep freezer", "fridge", "air conditioner", "inverter air conditioner", "light", "laptop", "phone charger",
  "router", "decoder", "washing machine", "pressing iron", "water pump", "microwave", "blender", "desktop computer".
  Translate Pidgin and brand names ("gen" is not an appliance; "DSTV" is "decoder"; "AC" is "air conditioner").
- "size" is a size the person states, such as "1.5 hp" or "43 inch", else null.
- "watts": running watts of one unit ONLY when the person states them, or when the appliance is not one of
  the names above; then give a typical figure, and typical hours of use in "from" and "to". Otherwise null.
- Keep every appliance the person mentions, small shop devices included (POS machine, clippers, sewing machine).
- "from" and "to": hours on a 24-hour clock ONLY when the person says when they use it. "all night" is 19 to 6.
  "till 11" for an evening appliance is 19 to 23. "in the morning" is 7 to 8. "all day" is 0 to 0. Otherwise null.
- Leave out anything that is not an appliance.`;

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Turns the model's JSON into appliances, dropping anything that is not the expected type. */
export function parseHousehold(reply: string): Appliance[] {
  const root = extractJson(reply) as { appliances?: unknown };
  const list = Array.isArray(root?.appliances) ? root.appliances : [];
  return list
    .filter((a): a is Record<string, unknown> => a !== null && typeof a === 'object')
    .filter((a) => typeof a.name === 'string' && a.name.trim() !== '')
    .map((a) => ({
      name: (a.name as string).toLowerCase().trim(),
      count: Math.max(1, Math.round(num(a.count) ?? 1)),
      size: typeof a.size === 'string' && a.size.trim() !== '' ? a.size : null,
      watts: num(a.watts),
      from: num(a.from),
      to: num(a.to),
    }));
}

export async function readHousehold(text: string, opts: AskOptions): Promise<{ appliances: Appliance[]; call: CallInfo }> {
  const { reply, call } = await ask(HOUSEHOLD_PROMPT, text, opts);
  return { appliances: parseHousehold(reply), call };
}
