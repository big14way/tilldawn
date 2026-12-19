// Reads one public Jiji.ng ad page and returns its title, price, place and description.
// Jiji refuses requests from some hosting providers. When that happens and the server holds its own
// copy of the ad from the day the ads were collected, that copy is used and the result says so.
// The copy is never sent to the visitor; only what the model extracts from it is.

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const unescape = (s: string): string =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);

const stripTags = (s: string): string =>
  unescape(s.replace(/<br\s*\/?>|<\/p>|<\/li>|<\/div>/gi, '\n').replace(/<[^>]+>/g, ''))
    .replace(/[ \t]+/g, ' ')
    .replace(/[ \t]*\n\s*/g, '\n')
    .trim();

export interface JijiAd {
  url: string;
  title: string;
  priceNgn: number | null;
  place: string | null;
  text: string;
  /** Set when the text is the server's copy from this date instead of a fresh fetch. */
  savedOn?: string;
}

let saved: Map<string, JijiAd> | null = null;
function savedAd(url: string): JijiAd | null {
  if (saved === null) {
    saved = new Map();
    const file = path.join(process.cwd(), 'dev', 'ads-raw.json');
    if (existsSync(file)) {
      const rows = JSON.parse(readFileSync(file, 'utf8')) as { url: string; title: string; price_ngn: string | number | null; place: string | null; text: string; read_on: string }[];
      for (const r of rows) {
        saved.set(r.url, { url: r.url, title: r.title, priceNgn: Number(r.price_ngn) || null, place: r.place, text: r.text, savedOn: r.read_on });
      }
    }
  }
  return saved.get(url) ?? null;
}

export const isJijiAdUrl = (value: string): boolean => {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && (u.hostname === 'jiji.ng' || u.hostname === 'www.jiji.ng') && u.pathname.endsWith('.html');
  } catch {
    return false;
  }
};

export function parseAd(url: string, page: string): JijiAd {
  const title = unescape((/<title>([^<]*)/.exec(page) ?? ['', ''])[1]).trim();
  const price = /Price:\s*₦\s*([\d,]+)/.exec(title);
  const place = /\[([^\]]+)\]\s*$/.exec(title);
  const body =
    /class="qa-description-text"[^>]*>([\s\S]*?)<\/(?:span|div)>\s*(?:<|$)/.exec(page) ??
    /b-advert__description-text"[^>]*>([\s\S]*?)<\/div>/.exec(page);
  return {
    url,
    title: title.split(/\s+-\s+[^-]*▷|\s*▷/)[0].trim(),
    priceNgn: price ? Number(price[1].replace(/,/g, '')) : null,
    place: place ? place[1] : null,
    text: body ? stripTags(body[1]) : '',
  };
}

export async function fetchAd(url: string): Promise<JijiAd> {
  if (!isJijiAdUrl(url)) throw new Error('Only links to a Jiji.ng ad page can be read.');
  let status = 0;
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(12_000), redirect: 'error' });
    status = res.status;
    if (res.ok) {
      const ad = parseAd(url, await res.text());
      if (ad.text.length >= 40) return ad;
    }
  } catch {
    // fall through to the saved copy
  }
  const copy = savedAd(url);
  if (copy) return copy;
  throw new Error(
    status === 403
      ? 'Jiji refuses requests from this server. Paste the text of the ad instead of its link.'
      : 'That link could not be read. Paste the text of the ad instead.',
  );
}
