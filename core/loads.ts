// Turns the appliances a seller promises into loads the simulator can run.
// Every figure is a stated assumption, chosen on the low side so the seller gets the benefit of the doubt:
// unstated counts are 1, an air conditioner of unstated size is 1 hp and runs only 4 hours of the night,
// and daytime appliances (iron, washing machine, pump) run one after another around midday, under the sun.

import type { Load } from './sim.ts';

export interface Appliance {
  name: string;
  count: number;
  /** A stated size such as "1.5 hp", or null. */
  size: string | null;
  /** Running watts of one unit, when the person states them or the model estimates them for an appliance not in the table. */
  watts?: number | null;
  /** Hours of use on a 24-hour clock, when the person states them ("AC from 10 p.m. to 5 a.m." is from 22, to 5). */
  from?: number | null;
  to?: number | null;
}

interface Rule {
  /** Matched against the appliance name in lower case. First match wins. */
  match: RegExp;
  label: string;
  watts: number;
  from: number;
  to: number;
  duty?: number;
  /** Start-up watts as a multiple of running watts, for motors and compressors. */
  surge?: number;
}

const ALL_DAY = { from: 0, to: 0 };
const EVENING = { from: 19, to: 23 };
const NIGHT = { from: 19, to: 6 };

/** Running watts of a non-inverter air conditioner by size, and of an inverter one. */
const AC_WATTS: [number, number, number][] = [
  // hp, standard, inverter type
  [1, 750, 500],
  [1.5, 1000, 650],
  [2, 1500, 1000],
];

const RULES: Rule[] = [
  { match: /small freezer|mini freezer/, label: 'small freezer', watts: 120, duty: 0.4, surge: 3, ...ALL_DAY },
  { match: /deep freezer|chest freezer|big freezer/, label: 'deep freezer', watts: 180, duty: 0.4, surge: 3, ...ALL_DAY },
  { match: /freezer/, label: 'freezer', watts: 150, duty: 0.4, surge: 3, ...ALL_DAY },
  { match: /fridge|refrigerator/, label: 'fridge', watts: 120, duty: 0.375, surge: 3, ...ALL_DAY },
  { match: /water dispenser|dispenser/, label: 'water dispenser', watts: 100, duty: 0.25, ...ALL_DAY },
  { match: /rechargeable fan|dc fan/, label: 'DC fan', watts: 25, ...NIGHT },
  { match: /fan/, label: 'fan', watts: 55, ...NIGHT },
  { match: /television|\btv\b|\btvs\b|home theat|sound system|speaker/, label: 'television', watts: 60, ...EVENING },
  { match: /decoder|dstv|gotv/, label: 'decoder', watts: 15, ...EVENING },
  { match: /light|bulb|lamp/, label: 'LED light', watts: 10, from: 19, to: 0 },
  { match: /laptop/, label: 'laptop', watts: 40, ...EVENING },
  { match: /phone|charger|charging/, label: 'phone charger', watts: 10, ...EVENING },
  { match: /wi-?fi|router|modem/, label: 'router', watts: 15, ...ALL_DAY },
  { match: /cctv|camera/, label: 'CCTV', watts: 30, ...ALL_DAY },
  { match: /\bpos\b/, label: 'POS machine', watts: 10, from: 9, to: 17 },
  { match: /desktop|computer|\bpc\b/, label: 'desktop computer', watts: 150, from: 9, to: 17 },
  { match: /printer|photocop|scanner/, label: 'printer', watts: 50, from: 10, to: 11 },
  { match: /washing machine|washer/, label: 'washing machine', watts: 500, from: 10, to: 11, surge: 2 },
  { match: /iron/, label: 'pressing iron', watts: 1000, from: 11, to: 11.5 },
  { match: /pump|sumo|borehole/, label: 'water pump', watts: 750, from: 12, to: 12.5, surge: 3 },
  { match: /microwave/, label: 'microwave', watts: 1000, from: 13, to: 13.25 },
  { match: /blender|grinder|mixer/, label: 'blender', watts: 400, from: 13.25, to: 13.5 },
  { match: /kettle|heater|cooker|hot ?plate|oven|toaster/, label: 'heating appliance', watts: 1500, from: 13.5, to: 13.75 },
];

/** Lights are sold as "lights": one entry stands for a home's bulbs, not one bulb. */
export const BULBS_WHEN_UNCOUNTED = 5;

const horsepower = (size: string | null, name: string): number => {
  const m = /([\d.]+)\s*hp/i.exec(`${size ?? ''} ${name}`);
  return m ? Number(m[1]) : 1;
};

function airConditioner(a: Appliance): Load {
  const hp = horsepower(a.size, a.name);
  const inverterType = /inverter/i.test(`${a.name} ${a.size ?? ''}`);
  // Use the nearest listed size at or above the stated one; above 2 hp, scale from 2 hp.
  const row = AC_WATTS.find(([size]) => hp <= size) ?? AC_WATTS[AC_WATTS.length - 1];
  const scale = hp > 2 ? hp / 2 : 1;
  const watts = Math.round((inverterType ? row[2] : row[1]) * scale);
  return {
    name: `${hp} hp ${inverterType ? 'inverter ' : ''}air conditioner`,
    watts,
    count: a.count,
    from: 21,
    to: 1,
    // An inverter-type unit ramps up; a standard compressor pulls about three times its running watts to start.
    ...(inverterType ? {} : { surgeW: watts * 3 }),
  };
}

const hour = (v: number | null | undefined): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 24 ? v % 24 : null;

/**
 * Loads for a list of appliances, plus the names that could not be turned into a load.
 * An appliance the table does not know is used only when it comes with a wattage; it is then listed in `offTable`.
 */
export function loadsFor(appliances: Appliance[]): { loads: Load[]; unknown: string[]; offTable: string[] } {
  const loads: Load[] = [];
  const unknown: string[] = [];
  const offTable: string[] = [];
  for (const a of appliances) {
    const name = a.name.toLowerCase();
    const count = Math.max(1, Math.round(a.count || 1));
    const from = hour(a.from);
    const to = hour(a.to);
    const hours = from !== null && to !== null ? { from, to } : null;
    const given = typeof a.watts === 'number' && a.watts > 0 ? a.watts : null;

    if (/air ?con|\bacs?\b|a\/c/.test(name)) {
      const ac = airConditioner({ ...a, count });
      loads.push({ ...ac, ...(hours ?? {}) });
      continue;
    }
    const rule = RULES.find((r) => r.match.test(name));
    if (!rule) {
      if (given === null) {
        unknown.push(a.name);
        continue;
      }
      offTable.push(a.name);
      loads.push({ name: a.name, watts: given, count, ...(hours ?? EVENING) });
      continue;
    }
    // A wattage stated for the appliance ("5 watts lighting point") replaces the table's figure.
    const stated = /([\d.]+)\s*(?:w|watts?)\b/i.exec(`${a.size ?? ''} ${name}`);
    const watts = given ?? (stated && Number(stated[1]) > 0 ? Number(stated[1]) : rule.watts);
    loads.push({
      name: rule.label,
      watts,
      count: rule.label === 'LED light' && count === 1 ? BULBS_WHEN_UNCOUNTED : count,
      from: hours?.from ?? rule.from,
      to: hours?.to ?? rule.to,
      ...(rule.duty ? { duty: rule.duty } : {}),
      ...(rule.surge ? { surgeW: watts * rule.surge } : {}),
    });
  }
  return { loads, unknown, offTable };
}

/** The same loads with every air conditioner taken out, to show what the package does without one. */
export const withoutAirConditioners = (loads: Load[]): Load[] => loads.filter((l) => !/air conditioner/.test(l.name));
