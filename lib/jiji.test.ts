import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchAd, isJijiAdUrl, parseAd } from './jiji.ts';

const AD_URL = 'https://jiji.ng/lagos/power-equipments/test-solar-bundle-abc123.html';

const PAGE = `<!doctype html>
<html><head>
<title>Test 3kVA solar bundle Price: ₦ 1,250,000 - Lagos ▷ [Lagos]</title>
</head><body>
<div class="qa-description-text">Test inverter with one lithium battery<br>Two panels &amp; a mount included</div>
<div class="other">Not part of the ad</div>
</body></html>`;

test('isJijiAdUrl accepts a jiji.ng ad page and rejects other hosts, plain http and non-ad paths', () => {
  assert.equal(isJijiAdUrl(AD_URL), true);
  assert.equal(isJijiAdUrl('https://www.jiji.ng/lagos/power-equipments/test-solar-bundle-abc123.html'), true);
  assert.equal(isJijiAdUrl('https://example.com/lagos/power-equipments/test-solar-bundle-abc123.html'), false);
  assert.equal(isJijiAdUrl('https://jiji.ng.example.com/lagos/power-equipments/test.html'), false);
  assert.equal(isJijiAdUrl('http://jiji.ng/lagos/power-equipments/test-solar-bundle-abc123.html'), false);
  assert.equal(isJijiAdUrl('https://jiji.ng/lagos/power-equipments/'), false);
  assert.equal(isJijiAdUrl('https://jiji.ng/lagos/power-equipments/test-solar-bundle-abc123.html?x=1'), true);
  assert.equal(isJijiAdUrl('not a url'), false);
});

test('parseAd pulls the title, price, place and description out of the page', () => {
  const ad = parseAd(AD_URL, PAGE);
  assert.equal(ad.url, AD_URL);
  assert.equal(ad.title, 'Test 3kVA solar bundle Price: ₦ 1,250,000');
  assert.equal(ad.priceNgn, 1250000);
  assert.equal(ad.place, 'Lagos');
  assert.equal(ad.text, 'Test inverter with one lithium battery\nTwo panels & a mount included');
});

test('fetchAd asks for the pasted text when Jiji answers 403 and no saved copy exists', async () => {
  const realFetch = globalThis.fetch;
  const requested: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    requested.push(String(input));
    return new Response('', { status: 403 });
  }) as typeof fetch;
  try {
    const url = 'https://jiji.ng/lagos/power-equipments/no-saved-copy-of-this-ad-000000.html';
    await assert.rejects(fetchAd(url), /Paste the text of the ad instead/);
    assert.deepEqual(requested, [url]);
  } finally {
    globalThis.fetch = realFetch;
  }
});
