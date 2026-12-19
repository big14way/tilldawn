// Tilldawn simulator: runs a household's appliances on a solar package, in 15-minute steps,
// until the daily pattern repeats, then reports the 24 hours from 6 p.m. to 6 p.m.
// Plain arithmetic, no model calls: every number here can be checked by hand.

export type Chemistry = 'lithium' | 'lead-acid';

export interface System {
  /** Continuous inverter output in kW. Use kvaToKw() when the seller gives kVA. null = not stated. */
  inverterKw: number | null;
  /** Nominal battery energy in kWh (volts x amp-hours / 1000). null = not stated. */
  batteryKwh: number | null;
  chemistry: Chemistry;
  /** Total panel rating in watts. 0 = no panels. */
  panelsW: number;
}

export interface Load {
  name: string;
  /** Running watts of one unit. */
  watts: number;
  count: number;
  /** Hours of the day it is on, [from, to) on a 24-hour clock. from > to wraps past midnight. from === to means all day. */
  from: number;
  to: number;
  /** Share of that time it actually draws power (a freezer compressor cycles). Default 1. */
  duty?: number;
  /** Start-up watts of one unit, if higher than running watts. */
  surgeW?: number;
}

export interface Assumptions {
  /** Share of the nominal battery energy that can be used before the inverter cuts off. */
  usable: Record<Chemistry, number>;
  /** DC to AC efficiency of the inverter. */
  inverterEff: number;
  /** Power the inverter draws for itself while on, in watts. */
  idleW: number;
  /** Share of panel rating that reaches the battery or the load (heat, dust, wiring, angle). */
  panelDerate: number;
  /** Fastest charge per hour as a share of nominal battery energy. */
  maxChargeRate: Record<Chemistry, number>;
  /** Energy kept per unit put into the battery. */
  chargeEff: number;
  /** Short start-up load an inverter carries, as a multiple of its continuous rating. */
  surgeFactor: number;
  /** Equivalent hours of full sun per day at the site. */
  peakSunHours: number;
  /** First and last hour of usable daylight. */
  sunrise: number;
  sunset: number;
  /**
   * Start the night with a full battery, as if the grid or a generator charged it.
   * 'auto' does this only when the package has no panels, since nothing else could charge it.
   */
  startFull: boolean | 'auto';
}

export const DEFAULTS: Assumptions = {
  usable: { lithium: 0.9, 'lead-acid': 0.5 },
  inverterEff: 0.9,
  idleW: 30,
  panelDerate: 0.75,
  maxChargeRate: { lithium: 0.5, 'lead-acid': 0.15 },
  chargeEff: 0.95,
  surgeFactor: 2,
  peakSunHours: 4.5,
  sunrise: 6.5,
  sunset: 18.5,
  startFull: 'auto',
};

export interface HourRow {
  /** Hour of the day this row starts at (18, 19, ... 23, 0, 1, ... 17). */
  hour: number;
  loadW: number;
  solarW: number;
  /** Usable battery energy left at the end of the hour, kWh. */
  batteryKwh: number;
  /** Minutes of this hour in which the appliances had no power. */
  minutesOff: number;
}

export type Verdict = 'lasts' | 'runs-out' | 'overload' | 'cannot-tell';

export interface Result {
  verdict: Verdict;
  /** Clock time ("02:15") the power first goes off after 6 p.m., or null. */
  offAt: string | null;
  /** Hours without power in the 24 hours from 6 p.m. */
  hoursOff: number;
  /** Highest running load, kW, and the inverter's limit. */
  peakLoadKw: number;
  inverterKw: number | null;
  /** Highest running load plus the largest single start-up surge, kW. */
  peakWithSurgeKw: number;
  usableKwh: number | null;
  /** Energy the appliances ask for in 24 hours, at the wall. */
  dailyNeedKwh: number;
  /** Energy the panels can deliver in 24 hours after losses. */
  dailySolarKwh: number;
  /** Battery level at 6 p.m. as a share of usable energy, once the daily pattern has settled. */
  startOfNight: number | null;
  hours: HourRow[];
  /** What the verdict could not take into account, in plain words. */
  missing: string[];
}

const STEP = 0.25; // hours
const STEPS_PER_DAY = 24 / STEP;

/** Sellers quote kVA; appliances draw kW. 0.8 is the usual power factor on these inverters. */
export function kvaToKw(kva: number, powerFactor = 0.8): number {
  return kva * powerFactor;
}

export function batteryKwhFrom(volts: number, ampHours: number, count = 1): number {
  return (volts * ampHours * count) / 1000;
}

function isOn(load: Load, t: number): boolean {
  if (load.from === load.to) return true;
  return load.from < load.to ? t >= load.from && t < load.to : t >= load.from || t < load.to;
}

/** Average running watts of everything switched on at clock time t. */
export function loadAt(loads: Load[], t: number): number {
  let w = 0;
  for (const l of loads) if (isOn(l, t)) w += l.watts * l.count * (l.duty ?? 1);
  return w;
}

/** Panel output in watts at clock time t: a half sine between sunrise and sunset whose area is peakSunHours. */
export function solarAt(panelsW: number, t: number, a: Assumptions): number {
  if (panelsW <= 0 || t < a.sunrise || t >= a.sunset) return 0;
  const day = a.sunset - a.sunrise;
  const peak = (a.peakSunHours * Math.PI) / (2 * day);
  return panelsW * a.panelDerate * peak * Math.sin((Math.PI * (t - a.sunrise)) / day);
}

function clock(t: number): string {
  const m = Math.round((((t % 24) + 24) % 24) * 60) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export function simulate(system: System, loads: Load[], overrides: Partial<Assumptions> = {}): Result {
  const a: Assumptions = { ...DEFAULTS, ...overrides };
  const missing: string[] = [];

  // Peaks: running load at each step, plus the largest start-up surge among what is on.
  let peakW = 0;
  let peakWithSurgeW = 0;
  let needWh = 0;
  let solarWh = 0;
  for (let i = 0; i < STEPS_PER_DAY; i++) {
    const t = i * STEP;
    const w = loadAt(loads, t);
    let extra = 0;
    for (const l of loads) if (isOn(l, t) && l.surgeW) extra = Math.max(extra, l.surgeW - l.watts);
    peakW = Math.max(peakW, w);
    peakWithSurgeW = Math.max(peakWithSurgeW, w + extra);
    needWh += w * STEP;
    solarWh += solarAt(system.panelsW, t + STEP / 2, a) * STEP;
  }

  const base = {
    peakLoadKw: peakW / 1000,
    peakWithSurgeKw: peakWithSurgeW / 1000,
    inverterKw: system.inverterKw,
    dailyNeedKwh: needWh / 1000,
    dailySolarKwh: solarWh / 1000,
  };

  if (system.inverterKw == null) missing.push('The inverter size is not stated, so overload could not be checked.');
  if (system.batteryKwh == null) {
    missing.push('The battery size is not stated, so the night could not be simulated.');
    return { verdict: 'cannot-tell', offAt: null, hoursOff: 0, usableKwh: null, startOfNight: null, hours: [], missing, ...base };
  }

  const usableWh = system.batteryKwh * 1000 * a.usable[system.chemistry];
  const maxChargeW = system.batteryKwh * 1000 * a.maxChargeRate[system.chemistry];

  // One step of the battery. Returns the new level and whether the appliances had power.
  const step = (soc: number, t: number): [number, boolean] => {
    const w = loadAt(loads, t);
    const demand = w > 0 ? w / a.inverterEff + a.idleW : a.idleW; // DC side
    const net = solarAt(system.panelsW, t + STEP / 2, a) - demand;
    if (net >= 0) return [Math.min(usableWh, soc + Math.min(net, maxChargeW) * a.chargeEff * STEP), true];
    const draw = -net * STEP;
    if (soc >= draw) return [soc - draw, true];
    return [0, w === 0];
  };

  // Start full at 6 p.m. Unless the battery is charged from the grid, repeat days until the
  // 6 p.m. level stops changing, so a full battery on day one cannot hide panels that are too small.
  const START = 18;
  const startFull = a.startFull === 'auto' ? system.panelsW <= 0 : a.startFull;
  let soc = usableWh;
  let startSoc = soc;
  if (startFull) {
    missing.push(
      system.panelsW <= 0
        ? 'No panel wattage is given, so no panels are counted and the battery is assumed to be fully charged from the grid or a generator by 6 p.m.'
        : 'The battery is assumed to be fully charged by 6 p.m. every day.',
    );
  } else {
    for (let day = 0; day < 14; day++) {
      startSoc = soc;
      for (let i = 0; i < STEPS_PER_DAY; i++) soc = step(soc, (START + i * STEP) % 24)[0];
      if (Math.abs(soc - startSoc) < usableWh * 0.005) break;
    }
  }

  // The reported day.
  const hours: HourRow[] = [];
  let offAt: string | null = null;
  let stepsOff = 0;
  soc = startSoc;
  for (let h = 0; h < 24; h++) {
    let minutesOff = 0;
    const hour = (START + h) % 24;
    for (let q = 0; q < 1 / STEP; q++) {
      const t = (START + h + q * STEP) % 24;
      const [next, served] = step(soc, t);
      soc = next;
      if (!served) {
        minutesOff += STEP * 60;
        stepsOff++;
        if (offAt == null) offAt = clock(t);
      }
    }
    hours.push({
      hour,
      loadW: Math.round(loadAt(loads, hour + 0.5)),
      solarW: Math.round(solarAt(system.panelsW, hour + 0.5, a)),
      batteryKwh: Math.round(soc / 10) / 100,
      minutesOff,
    });
  }

  const overload =
    system.inverterKw != null &&
    (peakW / 1000 > system.inverterKw || peakWithSurgeW / 1000 > system.inverterKw * a.surgeFactor);

  const verdict: Verdict = overload ? 'overload' : stepsOff > 0 ? 'runs-out' : 'lasts';
  return {
    verdict,
    offAt,
    hoursOff: stepsOff * STEP,
    usableKwh: usableWh / 1000,
    startOfNight: usableWh > 0 ? startSoc / usableWh : null,
    hours,
    missing,
    ...base,
  };
}
