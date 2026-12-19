// Puts the pieces together: a reading becomes a package, its promised appliances become loads,
// and the simulator says what happens at night, with and without the air conditioners.

import { loadsFor, withoutAirConditioners, type Appliance } from './loads.ts';
import { chemistryOf, toSystem, type Reading } from './read.ts';
import { simulate, type Load, type Result, type System } from './sim.ts';

const NIGHT_HOURS = new Set([18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5]);

/** True when the appliances lose power at any point between 6 p.m. and 6 a.m. */
export const offBeforeDawn = (r: Result): boolean => r.hours.some((h) => NIGHT_HOURS.has(h.hour) && h.minutesOff > 0);

export interface Judgement {
  system: System;
  batteryTypeAssumed: boolean;
  loads: Load[];
  /** Appliances that could not be turned into a load, so they were left out. */
  unknown: string[];
  /** Appliances not in the table whose watts came with the list. */
  offTable: string[];
  /** null when there are no appliances to run. */
  result: Result | null;
  /** The same night with every air conditioner left out; null when there is none in the list. */
  withoutAirConditioner: Result | null;
}

/** Runs a package on a list of appliances. */
export function judge(system: System, appliances: Appliance[], batteryTypeAssumed = false): Judgement {
  const { loads, unknown, offTable } = loadsFor(appliances);
  const hasAc = loads.some((l) => /air conditioner/.test(l.name));
  const rest = hasAc ? withoutAirConditioners(loads) : [];
  return {
    system,
    batteryTypeAssumed,
    loads,
    unknown,
    offTable,
    result: loads.length ? simulate(system, loads) : null,
    withoutAirConditioner: rest.length ? simulate(system, rest) : null,
  };
}

/** Runs the package in an ad on the appliances the same ad promises. */
export const judgeReading = (r: Reading): Judgement => judge(toSystem(r), r.appliances, chemistryOf(r).assumed);
