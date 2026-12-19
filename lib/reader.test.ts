import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ask, ReaderError } from '../core/nexus.ts';
import { isReaderError } from './reader.ts';

test('isReaderError recognises reader failures and leaves other errors alone', () => {
  assert.equal(isReaderError(new ReaderError('The model call failed with HTTP 503')), true);
  assert.equal(isReaderError(new Error('Jiji refuses requests from this server.')), false);
  assert.equal(isReaderError(new Error('The reply holds no JSON object.')), false);
  assert.equal(isReaderError('not an error'), false);
});

test('ask throws a reader error for an HTTP error, a network error and a timeout', async () => {
  const http = await ask('system', 'user', { apiKey: 'k', fetch: async () => new Response('bad', { status: 503 }) }).catch((e) => e);
  assert.equal(isReaderError(http), true);

  const network = await ask('system', 'user', {
    apiKey: 'k',
    fetch: async () => {
      throw new TypeError('fetch failed');
    },
  }).catch((e) => e);
  assert.equal(isReaderError(network), true);

  const timeout = await ask('system', 'user', {
    apiKey: 'k',
    fetch: async () => {
      throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    },
  }).catch((e) => e);
  assert.equal(isReaderError(timeout), true);
});
