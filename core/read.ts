// Tilldawn reader: turns a seller's ad or quote into specs the simulator can run.
// The model reads the text; plain code then checks the numbers and adds its own flags.

import { batteryKwhFrom, kvaToKw, type Chemistry, type System } from './sim.ts';

export type FlagKind = 'unit' | 'contradiction' | 'missing' | 'other';
export type FlagField = 'inverter' | 'battery' | 'panels' | 'appliances' | 'other';

export interface Flag {
  kind: FlagKind;
  field: FlagField;
  note: string;
  /** The seller's own words the flag points at, when there are any. */
  quote?: string;
  /** Who raised it: the model while reading, or a check in this file. */
  by: 'model' | 'check';
}

export interface Reading {
  inverter: { value: number | null; unit: 'kVA' | 'kW' | null; asWritten: string };
  battery: {
    kwh: number | null;
    volts: number | null;
    ah: number | null;
    count: number | null;
    chemistry: Chemistry | null;
    asWritten: string;
  };
  panels: { count: number | null; wattsEach: number | null; totalW: number | null; asWritten: string };
  appliances: { name: string; count: number; size: string | null; asWritten: string }[];
  /** Promises about running time or charging time, kept in the seller's words. */
  claims: string[];
  flags: Flag[];
}

export interface CallInfo {
  /** The model that served the request, as the API reports it. */
  model: string;
  ms: number;
  promptTokens: number | null;
  /** Tokens the model produced, reasoning included. */
  completionTokens: number | null;
  /** The part of those spent on reasoning before the answer, when the API reports it. */
  reasoningTokens: number | null;
  /** Completion tokens divided by the whole request time, so it is a floor on generation speed. */
  tokensPerSecond: number | null;
}

export const PROMPT = `You read solar package ads and installer quotes written in Nigeria and return what they state as JSON.
Report only what the text says. Never fill a gap with a typical value: use null.

Return one JSON object, with no text around it, in exactly this shape:
{
  "inverter": { "value": number|null, "unit": "kVA"|"kW"|null, "as_written": string },
  "battery": { "kwh": number|null, "volts": number|null, "ah": number|null, "count": number|null,
               "chemistry": "lithium"|"lead-acid"|null, "as_written": string },
  "panels": { "count": number|null, "watts_each": number|null, "total_w": number|null, "as_written": string },
  "appliances": [ { "name": string, "count": number, "size": string|null, "as_written": string } ],
  "claims": [ string ],
  "flags": [ { "kind": "unit"|"contradiction"|"missing"|"other",
               "field": "inverter"|"battery"|"panels"|"appliances"|"other",
               "note": string, "quote": string } ]
}

Rules:
- inverter: the continuous rating of the inverter. It is a power rating, in kVA or kW. If the seller writes it
  with an energy unit (kWh), keep the number, set unit to "kW" and raise a "unit" flag.
- battery: "kwh", "volts" and "ah" describe ONE battery unit, and "count" is the number of units
  ("10kWh battery x2" is kwh 10, count 2). When the text gives only a total for the whole bank, put the total
  in "kwh" and set "count" to 1. Fill "kwh" only when the text gives energy in kWh; do not work it out yourself. A system voltage written next to the
  inverter (for example "5kVA 48V inverter") is not a battery voltage.
  Tubular, gel, AGM and deep-cycle batteries are "lead-acid". LiFePO4 and lithium are "lithium".
- panels: number of panels and watts of one panel. "total_w" only when the text states a total.
- appliances: every appliance the seller says the package powers, one entry each. Split lists
  ("TV & decoder" is two entries). "count" is 1 unless a number is given. "size" is a stated size such as
  "1.5 hp", else null. Use a plain singular name ("television", "freezer", "air conditioner").
- claims: sentences that promise running time, backup hours or charging time, in the seller's words.
- flags: raise one whenever the text gives two different values for the same thing (kind "contradiction",
  quote both), uses a wrong kind of unit ("unit"), or leaves out a number a buyer needs to judge the package:
  the inverter rating, the battery capacity, the panel wattage ("missing"). Keep each note under 20 words.
- "as_written" and "quote" copy the seller's words exactly.`;

const num = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
};
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const obj = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Finds the JSON object in a model reply, even with reasoning text or a code fence around it. */
export function extractJson(reply: string): unknown {
  const text = reply.replace(/<think>[\s\S]*?<\/think>/g, '');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('The reply holds no JSON object.');
  return JSON.parse(text.slice(start, end + 1));
}

/** Turns the model's JSON into a Reading, dropping anything that is not the expected type. */
export function parseReading(reply: string): Reading {
  const root = obj(extractJson(reply));
  const inv = obj(root.inverter);
  const bat = obj(root.battery);
  const pan = obj(root.panels);
  const unit = str(inv.unit).toLowerCase();
  const chem = str(bat.chemistry).toLowerCase();
  const kinds: FlagKind[] = ['unit', 'contradiction', 'missing', 'other'];
  const fields: FlagField[] = ['inverter', 'battery', 'panels', 'appliances', 'other'];
  return {
    inverter: {
      value: num(inv.value),
      unit: unit === 'kva' ? 'kVA' : unit === 'kw' ? 'kW' : null,
      asWritten: str(inv.as_written),
    },
    battery: {
      kwh: num(bat.kwh),
      volts: num(bat.volts),
      ah: num(bat.ah),
      count: num(bat.count),
      chemistry: chem === 'lithium' ? 'lithium' : chem === 'lead-acid' ? 'lead-acid' : null,
      asWritten: str(bat.as_written),
    },
    panels: {
      count: num(pan.count),
      wattsEach: num(pan.watts_each),
      totalW: num(pan.total_w),
      asWritten: str(pan.as_written),
    },
    appliances: arr(root.appliances)
      .map(obj)
      .filter((a) => str(a.name) !== '')
      .map((a) => ({
        name: str(a.name).toLowerCase(),
        count: num(a.count) ?? 1,
        size: str(a.size) || null,
        asWritten: str(a.as_written),
      })),
    claims: arr(root.claims).map(str).filter(Boolean),
    flags: arr(root.flags)
      .map(obj)
      .filter((f) => str(f.note) !== '')
      .map((f) => ({
        kind: kinds.includes(str(f.kind) as FlagKind) ? (str(f.kind) as FlagKind) : 'other',
        field: fields.includes(str(f.field) as FlagField) ? (str(f.field) as FlagField) : 'other',
        note: str(f.note),
        ...(str(f.quote) ? { quote: str(f.quote) } : {}),
        by: 'model' as const,
      })),
  };
}

/** Battery energy in kWh for the whole bank: stated kWh x count, or volts x amp-hours x count. */
export function batteryKwh(r: Reading): number | null {
  const { kwh, volts, ah, count } = r.battery;
  if (kwh !== null) return kwh * (count ?? 1);
  if (volts !== null && ah !== null) return batteryKwhFrom(volts, ah, count ?? 1);
  return null;
}

/**
 * The battery type, and whether it had to be assumed. When the seller does not say, 12 V blocks are taken
 * as lead-acid, which is what they are in this market; anything else is taken as lithium, the kinder guess.
 */
export function chemistryOf(r: Reading): { chemistry: Chemistry; assumed: boolean } {
  if (r.battery.chemistry !== null) return { chemistry: r.battery.chemistry, assumed: false };
  const twelveVoltBlocks = r.battery.volts !== null && r.battery.volts <= 12;
  return { chemistry: twelveVoltBlocks ? 'lead-acid' : 'lithium', assumed: true };
}

/** Total panel watts: count x watts of one panel, or the stated total when the parts are missing. */
export function panelsW(r: Reading): number | null {
  const { count, wattsEach, totalW } = r.panels;
  if (count !== null && wattsEach !== null) return count * wattsEach;
  return totalW;
}

/** Checks done in code, so they do not depend on the model noticing. */
export function check(r: Reading): Flag[] {
  const flags: Flag[] = [];
  const has = (kind: FlagKind, field: FlagField) => r.flags.some((f) => f.kind === kind && f.field === field);
  if (r.inverter.value === null && !has('missing', 'inverter')) {
    flags.push({ kind: 'missing', field: 'inverter', note: 'The inverter rating is not stated.', by: 'check' });
  }
  if (batteryKwh(r) === null && !has('missing', 'battery')) {
    const what = r.battery.count !== null ? `${r.battery.count} batteries listed, but no` : 'No';
    flags.push({
      kind: 'missing',
      field: 'battery',
      note: `${what} capacity (kWh, or volts and Ah) is stated, so the running time cannot be worked out.`,
      ...(r.battery.asWritten ? { quote: r.battery.asWritten } : {}),
      by: 'check',
    });
  }
  const { count, wattsEach, totalW } = r.panels;
  if (count !== null && wattsEach !== null && totalW !== null && Math.abs(count * wattsEach - totalW) > 1) {
    flags.push({
      kind: 'contradiction',
      field: 'panels',
      note: `${count} panels of ${wattsEach} W make ${count * wattsEach} W, but the text states ${totalW} W.`,
      by: 'check',
    });
  }
  if (panelsW(r) === null && !has('missing', 'panels')) {
    flags.push({ kind: 'missing', field: 'panels', note: 'The panel wattage is not stated.', by: 'check' });
  }
  return flags;
}

/** The package as the simulator takes it. */
export function toSystem(r: Reading): System {
  const { value, unit } = r.inverter;
  return {
    inverterKw: value === null ? null : unit === 'kW' ? value : kvaToKw(value),
    batteryKwh: batteryKwh(r),
    chemistry: chemistryOf(r).chemistry,
    panelsW: panelsW(r) ?? 0,
  };
}

export interface ReadOptions {
  apiKey: string;
  /** OpenAI-compatible base URL. */
  baseUrl?: string;
  /** "auto" lets Fireworks Nexus pick the model for the request. */
  model?: string;
  fetch?: typeof fetch;
}

/** Sends one ad to the model and returns the reading, all flags, and what the call cost in time. */
export async function readAd(
  text: string,
  opts: ReadOptions,
): Promise<{ reading: Reading; flags: Flag[]; call: CallInfo; reply: string }> {
  const doFetch = opts.fetch ?? fetch;
  const url = `${opts.baseUrl ?? 'https://api.fireworks.ai/inference/v1'}/chat/completions`;
  const body: Record<string, unknown> = {
    model: opts.model ?? 'auto',
    temperature: 0,
    // Routed models may reason before they answer, and that reasoning counts against this limit.
    max_tokens: 8000,
    messages: [
      { role: 'system', content: PROMPT },
      { role: 'user', content: text },
    ],
    response_format: { type: 'json_object' },
  };
  const send = () =>
    doFetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${opts.apiKey}` },
      body: JSON.stringify(body),
    });

  const started = performance.now();
  let res = await send();
  if (res.status === 400) {
    // Not every routed model accepts response_format; the prompt alone still asks for JSON.
    delete body.response_format;
    res = await send();
  }
  if (!res.ok) throw new Error(`The model call failed with HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = obj(await res.json());
  const ms = Math.round(performance.now() - started);

  const choice = obj(arr(data.choices)[0]);
  const reply = str(obj(choice.message).content);
  if (reply === '' && choice.finish_reason === 'length') {
    throw new Error('The model used its whole token limit on reasoning and gave no answer.');
  }
  const reading = parseReading(reply);
  const usage = obj(data.usage);
  const completionTokens = num(usage.completion_tokens);
  return {
    reading,
    flags: [...reading.flags, ...check(reading)],
    call: {
      model: res.headers.get('x-firerouter-served-model') ?? str(data.model),
      ms,
      promptTokens: num(usage.prompt_tokens),
      completionTokens,
      reasoningTokens: num(obj(usage.completion_tokens_details).reasoning_tokens),
      tokensPerSecond: completionTokens !== null && ms > 0 ? Math.round((completionTokens / ms) * 1000) : null,
    },
    reply,
  };
}
