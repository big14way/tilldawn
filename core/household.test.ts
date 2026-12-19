import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHousehold } from './household.ts';
import { loadsFor } from './loads.ts';
import { loadAt } from './sim.ts';

test('parseHousehold keeps stated hours and drops entries without a name', () => {
  const list = parseHousehold(
    JSON.stringify({
      appliances: [
        { name: 'Standing Fan', count: 2, size: null, watts: null, from: 19, to: 6 },
        { name: 'air conditioner', count: 1, size: '1 hp', watts: null, from: 22, to: 5 },
        { name: '', count: 3 },
        'not an object',
        { name: 'television', count: 'one', size: '43 inch', watts: null, from: null, to: null },
      ],
    }),
  );
  assert.equal(list.length, 3);
  assert.deepEqual(list[0], { name: 'standing fan', count: 2, size: null, watts: null, from: 19, to: 6 });
  assert.equal(list[2].count, 1);
});

test('a parsed household becomes loads: two fans and a 1 hp air conditioner at 3 a.m.', () => {
  const { loads } = loadsFor(
    parseHousehold(
      JSON.stringify({
        appliances: [
          { name: 'standing fan', count: 2, size: null, watts: null, from: 19, to: 6 },
          { name: 'air conditioner', count: 1, size: '1 hp', watts: null, from: 22, to: 5 },
        ],
      }),
    ),
  );
  assert.equal(loadAt(loads, 3), 2 * 55 + 750);
  assert.equal(loadAt(loads, 12), 0);
});

test('a reply without a list gives no appliances', () => {
  assert.deepEqual(parseHousehold('{"appliances": "none"}'), []);
});
