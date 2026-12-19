import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { storedRead } from './stored.ts';

test('storedRead returns null for an unknown url', () => {
  assert.equal(storedRead('https://jiji.ng/lagos/power-equipments/not-in-the-file-000000.html'), null);
});

const file = path.join(process.cwd(), 'dev', 'readings.json');

test(
  'storedRead returns the first stored reading with its inverter, battery and appliances',
  { skip: !existsSync(file) && 'dev/readings.json is not on this machine' },
  () => {
    const data = JSON.parse(readFileSync(file, 'utf8')) as { reads: { url: string }[] };
    const stored = storedRead(data.reads[0].url);
    assert.ok(stored);
    assert.ok(stored.reading.inverter);
    assert.ok(stored.reading.battery);
    assert.ok(stored.reading.appliances);
  },
);
