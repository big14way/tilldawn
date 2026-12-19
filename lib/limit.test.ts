import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allow, PER_WINDOW } from './limit.ts';

const req = (ip: string) => new Request('http://localhost/api/read', { headers: { 'x-forwarded-for': ip } });

test('allow accepts up to the per-window limit and refuses the next request for the same address', () => {
  for (let i = 0; i < PER_WINDOW; i++) assert.equal(allow(req('203.0.113.1'), PER_WINDOW), true);
  assert.equal(allow(req('203.0.113.1'), PER_WINDOW), false);
  assert.equal(allow(req('203.0.113.2'), PER_WINDOW), true);
});
