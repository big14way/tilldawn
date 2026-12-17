import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulate, solarAt, loadAt, kvaToKw, batteryKwhFrom, DEFAULTS } from './sim.ts';
import type { Load, System } from './sim.ts';

const allDay = (name: string, watts: number, count = 1, duty = 1): Load => ({ name, watts, count, from: 0, to: 0, duty });

test('kVA and battery conversions', () => {
  assert.equal(kvaToKw(5), 4);
  assert.equal(batteryKwhFrom(12, 220, 4), 10.56);
});

test('a load that wraps past midnight is on at 2 a.m. and off at noon', () => {
  const fan: Load = { name: 'fan', watts: 55, count: 2, from: 19, to: 6 };
  assert.equal(loadAt([fan], 2), 110);
  assert.equal(loadAt([fan], 12), 0);
  assert.equal(loadAt([fan], 19), 110);
  assert.equal(loadAt([fan], 6), 0);
});

test('panel output over a day adds up to rating x derate x peak sun hours', () => {
  let wh = 0;
  for (let i = 0; i < 24 * 60; i++) wh += solarAt(1000, (i + 0.5) / 60, DEFAULTS) / 60;
  assert.ok(Math.abs(wh - 1000 * DEFAULTS.panelDerate * DEFAULTS.peakSunHours) < 2, `got ${wh}`);
  assert.equal(solarAt(1000, 3, DEFAULTS), 0);
});

test('no panels: a steady 300 W load empties a 2.5 kWh lithium battery when hand arithmetic says it should', () => {
  // usable = 2.5 x 0.9 = 2.25 kWh. DC draw = 300 / 0.9 + 30 = 363.3 W. 2250 / 363.3 = 6.19 h after 6 p.m. = 00:11.
  const sys: System = { inverterKw: 3, batteryKwh: 2.5, chemistry: 'lithium', panelsW: 0 };
  const r = simulate(sys, [allDay('load', 300)]);
  assert.equal(r.verdict, 'runs-out');
  assert.equal(r.offAt, '00:00'); // the 15-minute step that contains 00:11
  assert.equal(r.usableKwh, 2.25);
  assert.match(r.missing.join(' '), /no panels/);
});

test('startFull: false with no panels means nothing ever charges the battery', () => {
  const sys: System = { inverterKw: 3, batteryKwh: 2.5, chemistry: 'lithium', panelsW: 0 };
  const r = simulate(sys, [allDay('load', 300)], { startFull: false });
  assert.equal(r.offAt, '18:00');
});

test('the same load lasts on a battery four times the size with panels to refill it', () => {
  const sys: System = { inverterKw: 3, batteryKwh: 10, chemistry: 'lithium', panelsW: 3600 };
  const r = simulate(sys, [allDay('load', 300)]);
  assert.equal(r.verdict, 'lasts');
  assert.equal(r.offAt, null);
  assert.equal(r.hoursOff, 0);
  // need 7.2 kWh a day at the wall; panels give 3600 x 0.75 x 4.5 = 12.15 kWh
  assert.ok(Math.abs(r.dailyNeedKwh - 7.2) < 0.01);
  assert.ok(Math.abs(r.dailySolarKwh - 12.15) < 0.05);
});

test('panels too small to refill the battery: the night starts below full and the power goes off', () => {
  // need 7.2 kWh a day; 600 W of panels give about 2 kWh. A full battery on day one hides this; the settled day shows it.
  const sys: System = { inverterKw: 3, batteryKwh: 10, chemistry: 'lithium', panelsW: 600 };
  const r = simulate(sys, [allDay('load', 300)]);
  assert.equal(r.verdict, 'runs-out');
  assert.ok(r.startOfNight !== null && r.startOfNight < 0.5, `night started at ${r.startOfNight}`);
});

test('lead-acid gives half its nameplate: 4 x 12 V 200 Ah is 9.6 kWh on paper, 4.8 kWh usable', () => {
  const sys: System = { inverterKw: 4, batteryKwh: batteryKwhFrom(12, 200, 4), chemistry: 'lead-acid', panelsW: 0 };
  const r = simulate(sys, []);
  assert.ok(Math.abs((r.usableKwh ?? 0) - 4.8) < 1e-9);
  assert.equal(r.verdict, 'lasts');
});

test('running load above the inverter rating is an overload', () => {
  const sys: System = { inverterKw: kvaToKw(1.5), batteryKwh: 5, chemistry: 'lithium', panelsW: 2000 };
  const r = simulate(sys, [{ name: '1.5 HP air conditioner', watts: 1400, count: 1, from: 20, to: 24 }]);
  assert.equal(r.verdict, 'overload');
  assert.equal(r.peakLoadKw, 1.4);
});

test('a start-up surge above twice the rating is an overload even when the running load fits', () => {
  const sys: System = { inverterKw: 1, batteryKwh: 5, chemistry: 'lithium', panelsW: 2000 };
  const r = simulate(sys, [{ name: 'pump', watts: 750, count: 1, from: 8, to: 9, surgeW: 2250 }]);
  assert.equal(r.peakLoadKw, 0.75);
  assert.equal(r.peakWithSurgeKw, 2.25);
  assert.equal(r.verdict, 'overload');
});

test('a quote with no battery size cannot be judged, and says why', () => {
  const sys: System = { inverterKw: 2.8, batteryKwh: null, chemistry: 'lead-acid', panelsW: 1800 };
  const r = simulate(sys, [allDay('freezer', 150, 1, 0.4)]);
  assert.equal(r.verdict, 'cannot-tell');
  assert.match(r.missing.join(' '), /battery size is not stated/);
});

test('the 24 reported hours start at 6 p.m. and the battery never goes below zero or above usable', () => {
  const sys: System = { inverterKw: 3, batteryKwh: 5, chemistry: 'lithium', panelsW: 2400 };
  const r = simulate(sys, [allDay('freezer', 150, 1, 0.4), { name: 'fan', watts: 55, count: 2, from: 19, to: 6 }]);
  assert.equal(r.hours.length, 24);
  assert.equal(r.hours[0].hour, 18);
  assert.equal(r.hours[23].hour, 17);
  for (const h of r.hours) assert.ok(h.batteryKwh >= 0 && h.batteryKwh <= (r.usableKwh ?? 0) + 1e-9);
});
