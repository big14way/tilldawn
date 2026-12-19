import { test } from 'node:test';
import assert from 'node:assert/strict';
import { batteryKwh, check, chemistryOf, extractJson, panelsW, parseReading, readAd, toSystem } from './read.ts';

const reply = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    inverter: { value: 5, unit: 'kVA', as_written: '5kVA 48V Hybrid Solar Inverter' },
    battery: { kwh: null, volts: 12, ah: 220, count: 4, chemistry: 'lead-acid', as_written: '4 x 12V 220Ah Tubular' },
    panels: { count: 8, watts_each: 350, total_w: null, as_written: '8 x 350W' },
    appliances: [
      { name: 'Freezer', count: 1, size: null, as_written: 'Freezer' },
      { name: 'air conditioner', count: 1, size: '1 hp', as_written: '1HP Inverter AC' },
    ],
    claims: ['Backup Time: 10-20 hours depending on load'],
    flags: [],
    ...over,
  });

test('extractJson reads JSON inside a code fence and after reasoning text', () => {
  assert.deepEqual(extractJson('<think>{"x":0}</think>\n```json\n{"a":1}\n```'), { a: 1 });
  assert.throws(() => extractJson('no object here'));
});

test('battery energy is volts x amp-hours x count when kWh is not stated', () => {
  const r = parseReading(reply());
  assert.equal(batteryKwh(r), 10.56); // 12 V x 220 Ah x 4 = 10,560 Wh
  assert.equal(panelsW(r), 2800); // 8 x 350 W
  assert.deepEqual(check(r), []);
});

test('stated kWh is per unit: two 10 kWh batteries are 20 kWh', () => {
  const two = parseReading(reply({ battery: { kwh: 10, volts: null, ah: null, count: 2, chemistry: 'lithium', as_written: '10kwh Lithium Ion Battery x2' } }));
  assert.equal(batteryKwh(two), 20);
  const one = parseReading(reply({ battery: { kwh: 5, volts: null, ah: null, count: null, chemistry: 'lithium', as_written: '5kwh lithium battery' } }));
  assert.equal(batteryKwh(one), 5);
});

test('an unstated battery type is assumed: 12 V blocks lead-acid, anything else lithium', () => {
  const bat = (b: Record<string, unknown>) =>
    parseReading(reply({ battery: { kwh: null, volts: null, ah: null, count: null, chemistry: null, as_written: '', ...b } }));
  assert.deepEqual(chemistryOf(bat({ volts: 12, ah: 200, count: 4 })), { chemistry: 'lead-acid', assumed: true });
  assert.deepEqual(chemistryOf(bat({ volts: 48, ah: 200, count: 1 })), { chemistry: 'lithium', assumed: true });
  assert.deepEqual(chemistryOf(bat({ kwh: 3.02 })), { chemistry: 'lithium', assumed: true });
  assert.deepEqual(chemistryOf(parseReading(reply())), { chemistry: 'lead-acid', assumed: false });
});

test('toSystem converts kVA to kW and keeps a kW rating as it is', () => {
  assert.deepEqual(toSystem(parseReading(reply())), {
    inverterKw: 4, // 5 kVA x 0.8
    batteryKwh: 10.56,
    chemistry: 'lead-acid',
    panelsW: 2800,
  });
  const kw = parseReading(reply({ inverter: { value: 3, unit: 'kW', as_written: '3kwh inverter' } }));
  assert.equal(toSystem(kw).inverterKw, 3);
});

test('a battery count without a capacity is flagged by the check', () => {
  const r = parseReading(
    reply({ battery: { kwh: null, volts: null, ah: null, count: 2, chemistry: 'lead-acid', as_written: '2 Tubular Batteries' } }),
  );
  assert.equal(batteryKwh(r), null);
  const flags = check(r);
  assert.equal(flags.length, 1);
  assert.equal(flags[0].kind, 'missing');
  assert.equal(flags[0].field, 'battery');
  assert.equal(flags[0].by, 'check');
  assert.equal(toSystem(r).batteryKwh, null);
});

test('the check does not repeat a flag the model already raised', () => {
  const r = parseReading(
    reply({
      battery: { kwh: null, volts: null, ah: null, count: 8, chemistry: 'lead-acid', as_written: '8pcs Tubular' },
      flags: [{ kind: 'missing', field: 'battery', note: 'Battery capacity not stated.', quote: '8pcs Tubular' }],
    }),
  );
  assert.deepEqual(check(r), []);
  assert.equal(r.flags[0].by, 'model');
});

test('a stated panel total that disagrees with count x watts is flagged', () => {
  const r = parseReading(reply({ panels: { count: 6, watts_each: 300, total_w: 2000, as_written: '6 x 300W (2,000W)' } }));
  const flags = check(r);
  assert.equal(flags.length, 1);
  assert.equal(flags[0].kind, 'contradiction');
  assert.equal(panelsW(r), 1800);
});

test('wrong types in the reply become null instead of passing through', () => {
  const r = parseReading(
    reply({ inverter: { value: 'about five', unit: 'watts', as_written: 5 }, appliances: [{ name: '' }, { name: 'Fan' }] }),
  );
  assert.equal(r.inverter.value, null);
  assert.equal(r.inverter.unit, null);
  assert.equal(r.inverter.asWritten, '');
  assert.deepEqual(r.appliances, [{ name: 'fan', count: 1, size: null, asWritten: '' }]);
  assert.equal(toSystem(r).inverterKw, null);
});

test('readAd sends the ad, retries without response_format on HTTP 400, and reports the serving model', async () => {
  const bodies: Record<string, unknown>[] = [];
  const fake = (async (_url: string | URL | Request, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)));
    if (bodies.length === 1) return new Response('response_format not supported', { status: 400 });
    return new Response(
      JSON.stringify({
        model: 'auto',
        choices: [{ message: { content: reply() } }],
        usage: { prompt_tokens: 700, completion_tokens: 240 },
      }),
      { status: 200, headers: { 'x-firerouter-served-model': 'some-open-model' } },
    );
  }) as typeof fetch;

  const out = await readAd('5kVA package …', { apiKey: 'test', fetch: fake });
  assert.equal(bodies.length, 2);
  assert.ok('response_format' in bodies[0]);
  assert.ok(!('response_format' in bodies[1]));
  assert.equal(bodies[1].model, 'auto');
  assert.equal(out.call.model, 'some-open-model');
  assert.equal(out.call.completionTokens, 240);
  assert.equal(out.reading.appliances.length, 2);
  assert.deepEqual(out.flags, []);
});

test('readAd says so when the model spends its whole limit on reasoning', async () => {
  const fake = (async () =>
    new Response(
      JSON.stringify({ choices: [{ finish_reason: 'length', message: { content: '', reasoning_content: 'thinking…' } }] }),
      { status: 200 },
    )) as typeof fetch;
  await assert.rejects(readAd('…', { apiKey: 'test', fetch: fake }), /token limit on reasoning/);
});
