// Reads one public Jiji.ng ad page and returns its title, price, place and description.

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
  const res = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20_000), redirect: 'error' });
  if (!res.ok) throw new Error(`Jiji answered HTTP ${res.status} for that link.`);
  const ad = parseAd(url, await res.text());
  if (ad.text.length < 40) throw new Error('That page has no ad description to read.');
  return ad;
}
