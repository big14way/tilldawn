// Reads every collected ad with Fireworks Nexus, runs each package on the appliances its own ad promises,
// and writes the results to data/market.json (links, extracted specs and verdicts; not the sellers' text).
//
//   node --env-file=.env scripts/measure.ts            read all ads again
//   node --env-file=.env scripts/measure.ts --cached   reuse dev/readings.json, only re-run the simulation
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { batteryKwh, chemistryOf, panelsW, readAd, toSystem, type CallInfo, type Flag, type Reading } from '../core/read.ts';
import { loadsFor, withoutAirConditioners } from '../core/loads.ts';
import { simulate, type Result } from '../core/sim.ts';

const root = new URL('..', import.meta.url).pathname;
const RAW = root + 'dev/ads-raw.json';
const CACHE = root + 'dev/readings.json';
const OUT = root + 'data/market.json';
const PARALLEL = 6;

interface RawAd { url: string; title: string; price_ngn: string; place: string; text: string; read_on: string }
interface Read { url: string; reading: Reading; flags: Flag[]; call: CallInfo }

const ads: RawAd[] = JSON.parse(readFileSync(RAW, 'utf8'));
let reads: Read[] = [];
let wallMs: number | null = null;

if (process.argv.includes('--cached') && existsSync(CACHE)) {
  ({ reads, wallMs } = JSON.parse(readFileSync(CACHE, 'utf8')));
} else {
  const apiKey = process.env.FIREWORKS_API_KEY;
  if (!apiKey) throw new Error('FIREWORKS_API_KEY is not set.');
  const started = performance.now();
  const queue = [...ads];
  const failed: string[] = [];
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (let ad = queue.shift(); ad; ad = queue.shift()) {
        const text = `${ad.title}. ${ad.text}`;
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            const { reading, flags, call } = await readAd(text, { apiKey });
            reads.push({ url: ad.url, reading, flags, call });
            break;
          } catch (err) {
            if (attempt === 2) failed.push(`${ad.url}: ${(err as Error).message.slice(0, 120)}`);
          }
        }
      }
    }),
  );
  wallMs = Math.round(performance.now() - started);
  writeFileSync(CACHE, JSON.stringify({ wallMs, reads }, null, 1));
  if (failed.length) console.log(`Could not read ${failed.length} ads:\n  ${failed.join('\n  ')}`);
}

const NIGHT_HOURS = new Set([18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5]);
const offBeforeDawn = (r: Result) => r.hours.some((h) => NIGHT_HOURS.has(h.hour) && h.minutesOff > 0);
const brief = (r: Result) => ({
  verdict: r.verdict,
  offAt: r.offAt,
  offBeforeDawn: offBeforeDawn(r),
  hoursOff: r.hoursOff,
  peakLoadKw: Number(r.peakLoadKw.toFixed(2)),
  peakWithSurgeKw: Number(r.peakWithSurgeKw.toFixed(2)),
  usableKwh: r.usableKwh === null ? null : Number(r.usableKwh.toFixed(2)),
  dailyNeedKwh: Number(r.dailyNeedKwh.toFixed(2)),
  dailySolarKwh: Number(r.dailySolarKwh.toFixed(2)),
  startOfNight: r.startOfNight === null ? null : Number(r.startOfNight.toFixed(2)),
});

const byUrl = new Map(ads.map((a) => [a.url, a]));
const rows = reads
  .map(({ url, reading, flags, call }) => {
    const ad = byUrl.get(url)!;
    const system = toSystem(reading);
    const { loads, unknown } = loadsFor(reading.appliances);
    const result = loads.length ? simulate(system, loads) : null;
    const noAc = loads.length && loads.some((l) => /air conditioner/.test(l.name)) ? withoutAirConditioners(loads) : null;
    return {
      url,
      place: ad.place,
      priceNgn: Number(ad.price_ngn) || null,
      collectedOn: ad.read_on,
      model: call.model,
      ms: call.ms,
      inverter: { value: reading.inverter.value, unit: reading.inverter.unit, kw: system.inverterKw },
      batteryKwh: batteryKwh(reading),
      chemistry: chemistryOf(reading).chemistry,
      batteryTypeAssumed: chemistryOf(reading).assumed,
      panelsW: panelsW(reading),
      appliances: reading.appliances.map(({ name, count, size }) => ({ name, count, size })),
      notSimulated: unknown,
      promisesRunningTime: reading.claims.length > 0,
      flags: flags.map(({ kind, field, note, by }) => ({ kind, field, note, by })),
      result: result && brief(result),
      withoutAirConditioner: noAc && noAc.length ? brief(simulate(system, noAc)) : null,
    };
  })
  .sort((a, b) => a.url.localeCompare(b.url));

const judged = rows.filter((r) => r.result && r.result.verdict !== 'cannot-tell');
const summary = {
  adsRead: rows.length,
  readSeconds: wallMs === null ? null : Number((wallMs / 1000).toFixed(1)),
  parallelRequests: PARALLEL,
  models: [...new Set(rows.map((r) => r.model))],
  batteryCapacityNotStated: rows.filter((r) => r.batteryKwh === null).length,
  noAppliancesListed: rows.filter((r) => r.appliances.length === 0).length,
  couldBeJudged: judged.length,
  offBeforeDawn: judged.filter((r) => r.result!.offBeforeDawn).length,
  overload: judged.filter((r) => r.result!.verdict === 'overload').length,
  lasts: judged.filter((r) => r.result!.verdict === 'lasts').length,
  offBeforeDawnEvenWithoutAirConditioner: judged.filter(
    (r) => r.result!.offBeforeDawn && (r.withoutAirConditioner ? r.withoutAirConditioner.offBeforeDawn : true),
  ).length,
  adsWithAFlag: rows.filter((r) => r.flags.length > 0).length,
  flags: {
    contradiction: rows.filter((r) => r.flags.some((f) => f.kind === 'contradiction')).length,
    unit: rows.filter((r) => r.flags.some((f) => f.kind === 'unit')).length,
    missing: rows.filter((r) => r.flags.some((f) => f.kind === 'missing')).length,
  },
};

mkdirSync(root + 'data', { recursive: true });
writeFileSync(OUT, JSON.stringify({ summary, ads: rows }, null, 1));
console.log(JSON.stringify(summary, null, 1));
