import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadsFor, withoutAirConditioners } from './loads.ts';
import { loadAt, simulate } from './sim.ts';

const ap = (name: string, count = 1, size: string | null = null) => ({ name, count, size });

test('a freezer cycles: 150 W running, 60 W on average, all day', () => {
  const { loads, unknown } = loadsFor([ap('freezer')]);
  assert.deepEqual(unknown, []);
  assert.equal(loadAt(loads, 3), 60);
  assert.equal(loadAt(loads, 14), 60);
  assert.equal(loads[0].surgeW, 450);
});

test('the more specific name wins: a small freezer is not a plain freezer', () => {
  assert.equal(loadsFor([ap('small freezer')]).loads[0].watts, 120);
  assert.equal(loadsFor([ap('deep freezer', 2)]).loads[0].count, 2);
});

test('air conditioner size and type set the watts; unstated size is 1 hp', () => {
  assert.equal(loadsFor([ap('air conditioner')]).loads[0].watts, 750);
  assert.equal(loadsFor([ap('air conditioner', 1, '1.5 hp')]).loads[0].watts, 1000);
  assert.equal(loadsFor([ap('1.5HP air conditioner')]).loads[0].watts, 1000);
  const inv = loadsFor([ap('inverter ac', 1, '1 hp')]).loads[0];
  assert.equal(inv.watts, 500);
  assert.equal(inv.surgeW, undefined);
  assert.equal(loadsFor([ap('ac', 2, '2hp')]).loads[0].count, 2);
});

test('an air conditioner runs 9 p.m. to 1 a.m. only', () => {
  const { loads } = loadsFor([ap('air conditioner')]);
  assert.equal(loadAt(loads, 20), 0);
  assert.equal(loadAt(loads, 22), 750);
  assert.equal(loadAt(loads, 0.5), 750);
  assert.equal(loadAt(loads, 1), 0);
});

test('"lights" with no count stands for five bulbs; a stated count is kept', () => {
  assert.equal(loadsFor([ap('light')]).loads[0].count, 5);
  assert.equal(loadsFor([ap('led light', 12)]).loads[0].count, 12);
  assert.equal(loadAt(loadsFor([ap('light')]).loads, 20), 50);
  assert.equal(loadAt(loadsFor([ap('light')]).loads, 2), 0);
});

test('a wattage the seller states replaces the table figure', () => {
  const { loads } = loadsFor([ap('lighting point', 50, '5 watts'), ap('60w standing fan')]);
  assert.equal(loads[0].watts, 5);
  assert.equal(loads[0].count, 50);
  assert.equal(loads[1].watts, 60);
});

test('stated hours replace the usual ones, and an off-table appliance needs a wattage', () => {
  const { loads, unknown, offTable } = loadsFor([
    { name: 'air conditioner', count: 1, size: '1 hp', from: 22, to: 5 },
    { name: 'sewing machine', count: 2, size: null, watts: 100, from: 9, to: 17 },
    { name: 'aquarium', count: 1, size: null },
  ]);
  assert.equal(loadAt(loads, 4), 750);
  assert.equal(loadAt(loads, 21), 0);
  assert.equal(loadAt(loads, 12), 200);
  assert.deepEqual(offTable, ['sewing machine']);
  assert.deepEqual(unknown, ['aquarium']);
});

test('watts a person states for a table appliance are used', () => {
  const { loads } = loadsFor([{ name: 'light', count: 3, size: null, watts: 20 }]);
  assert.equal(loads[0].watts, 20);
  assert.equal(loads[0].count, 3);
});

test('names the table does not know are returned, not guessed', () => {
  const { loads, unknown, offTable } = loadsFor([ap('fan'), ap('hair dryer salon chair')]);
  assert.deepEqual(offTable, []);
  assert.equal(loads.length, 1);
  assert.deepEqual(unknown, ['hair dryer salon chair']);
});

test('daytime appliances do not overlap each other', () => {
  const { loads } = loadsFor([ap('washing machine'), ap('pressing iron'), ap('water pump'), ap('microwave')]);
  for (let t = 0; t < 24; t += 0.25) assert.ok(loadAt(loads, t) <= 1000, `stacked at ${t}`);
});

test('ad A from the gate test: 5 kWh lithium with a 1 hp air conditioner runs out; without it, it lasts', () => {
  const system = { inverterKw: 3, batteryKwh: 5, chemistry: 'lithium' as const, panelsW: 2400 };
  const { loads } = loadsFor([
    ap('television'), ap('decoder'), ap('freezer'), ap('fan'), ap('light'), ap('washing machine'), ap('air conditioner', 1, '1hp'),
  ]);
  // Night need at the wall, 6 p.m. to 6 a.m.: freezer 60 W x 12 h = 0.72, fan 55 W x 11 h = 0.605,
  // TV + decoder 75 W x 4 h = 0.3, lights 50 W x 5 h = 0.25, air conditioner 750 W x 4 h = 3.0: 4.875 kWh.
  // Through a 90% inverter plus 30 W idle that is about 5.78 kWh from a battery that gives 4.5.
  const withAc = simulate(system, loads);
  assert.equal(withAc.verdict, 'runs-out');
  assert.ok(withAc.offAt !== null && (withAc.offAt >= '00:00' && withAc.offAt < '06:00'), `off at ${withAc.offAt}`);
  // Without it: 1.875 kWh at the wall, about 2.44 kWh from the battery.
  assert.equal(simulate(system, withoutAirConditioners(loads)).verdict, 'lasts');
});

test('the builder\'s own wall: four bulbs and fans in three rooms from 8 p.m. on one 2.56 kWh lithium battery', () => {
  // SAKO 4200 VA inverter (3.36 kW) and one 25.6 V 100 Ah LiFePO4 battery, full when switched on.
  const system = { inverterKw: 3.36, batteryKwh: 2.56, chemistry: 'lithium' as const, panelsW: 0 };
  const evening = [
    { name: 'light', count: 4, size: null, watts: 20, from: 20, to: 0 },
    { name: 'fan', count: 3, size: null, from: 20, to: 0 },
  ];
  // 4 bulbs x 20 W + 3 fans x 55 W = 245 W at the wall, 245 / 0.9 + 30 = 302 W from the battery,
  // plus 30 W of inverter idle from 6 p.m. to 8 p.m.
  const r = simulate(system, loadsFor(evening).loads, { startFull: true });
  const left = (hour: number) => Math.round((r.hours.find((h) => h.hour === hour)!.batteryKwh / r.usableKwh!) * 100);
  assert.equal(left(22), 58); // at 11 p.m.
  assert.equal(left(23), 45); // at midnight
  assert.equal(r.verdict, 'lasts');
  // Left on until morning, the same load empties the battery in the small hours.
  const allNight = evening.map((a) => ({ ...a, to: 6 }));
  assert.equal(simulate(system, loadsFor(allNight).loads, { startFull: true }).offAt, '03:15');
});
