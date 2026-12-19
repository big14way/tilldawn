'use client';
import { useMemo, useState } from 'react';
import { judge, offBeforeDawn, type Judgement } from '@/core/judge.ts';
import type { Appliance } from '@/core/loads.ts';
import type { CallInfo } from '@/core/nexus.ts';
import type { Flag, Reading } from '@/core/read.ts';
import { simulate, type Load, type Result, type System } from '@/core/sim.ts';
import { beforeDawn, clock, kw, kwh, naira } from '@/lib/format.ts';
import { market } from '@/lib/market.ts';
import { Letters } from './Letters.tsx';
import { NightChart } from './NightChart.tsx';
import { Reveal } from './Reveal.tsx';

interface ReadReply extends Judgement {
  source: { url: string; title: string; priceNgn: number | null; place: string | null; savedOn: string | null } | null;
  reading: Reading;
  flags: Flag[];
  call: CallInfo;
  storedOn?: string | null;
  error?: string;
}
interface HouseReply {
  appliances: Appliance[];
  loads: Load[];
  unknown: string[];
  offTable: string[];
  call: CallInfo;
  error?: string;
}

const EXAMPLE_QUOTE =
  '5KVA SOLAR PACKAGE. 5kva hybrid inverter, 2 units of 220ah tubular battery, 6pcs 450w mono panels (3kw). ' +
  'It will power 1.5hp AC, deep freezer, 2 TVs, 6 fans, lights and washing machine. 24 hours light guaranteed. ' +
  'Price 2.8m, installation included.';
const OWN_WALL = 'SAKO E-Sun 4200VA inverter. One LVTOPSUN LVTS-256100 25.6V 100AH 2.56KWH LiFePO4 power wall. 3 solar panels.';

// What the page shows before anything is read: plain arithmetic on a small real setup, no model call.
const START_SYSTEM: System = { inverterKw: 3.36, batteryKwh: 2.56, chemistry: 'lithium', panelsW: 1350 };
const START_HOUSE: Appliance[] = [
  { name: 'fridge', count: 1, size: null },
  { name: 'fan', count: 2, size: null },
  { name: 'television', count: 1, size: null },
  { name: 'decoder', count: 1, size: null },
  { name: 'light', count: 1, size: null },
];

const liveAds = (() => {
  const withFlag = (kind: string) => market.ads.find((a) => a.result && a.flags.some((f) => f.kind === kind && f.by === 'model'));
  return [withFlag('contradiction'), withFlag('unit')].filter((a): a is NonNullable<typeof a> => Boolean(a)).map((a) => a.url);
})();

async function post<T>(path: string, text: string): Promise<T> {
  const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `The server answered ${res.status}.`);
  return data as T;
}

function headline(result: Result | null, hasBattery: boolean): [string, string] {
  if (!hasBattery) return ['Can’t tell', 'The battery size is missing, so nobody can work out the night.'];
  if (!result) return ['No appliances yet', 'The text promises no appliances. Say what your house runs, below.'];
  if (result.verdict === 'overload')
    return ['Overload', `The appliances pull up to ${kw(result.peakWithSurgeKw)} at start-up on an inverter that carries ${kw(result.inverterKw ?? 0)}.`];
  if (result.offAt && offBeforeDawn(result)) {
    const gap = beforeDawn(result.offAt);
    return [`Off at ${clock(result.offAt)}`, gap ? `${gap} before dawn. The battery gives ${kwh(result.usableKwh ?? 0)}; the night asks for more.` : 'The battery is empty before the sun is back.'];
  }
  if (result.offAt) return [`Off at ${clock(result.offAt)}`, 'It lasts the night, but the panels do not refill the battery for the next one.'];
  const atDawn = result.hours.find((h) => h.hour === 5)?.batteryKwh ?? 0;
  const share = result.usableKwh ? Math.round((atDawn / result.usableKwh) * 100) : 0;
  return ['Lasts till dawn', `${share}% of the battery is left at 6 a.m.`];
}

const speed = (c: CallInfo) =>
  `${c.model} · ${(c.ms / 1000).toFixed(1)} s${c.tokensPerSecond ? ` · ${c.tokensPerSecond} tokens/s` : ''}`;

export function Tool() {
  const [text, setText] = useState('');
  const [house, setHouse] = useState('');
  const [busy, setBusy] = useState<'ad' | 'house' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [read, setRead] = useState<ReadReply | null>(null);
  const [home, setHome] = useState<HouseReply | null>(null);

  const system = read?.system ?? START_SYSTEM;
  const current: Judgement = useMemo(() => {
    if (home) return judge(system, home.appliances, read?.batteryTypeAssumed ?? false);
    if (read) return read;
    return judge(START_SYSTEM, START_HOUSE);
  }, [home, read, system]);

  const [big, note] = headline(current.result, system.batteryKwh !== null);
  const chartResult = current.result && current.result.verdict !== 'cannot-tell' ? current.result : null;

  // Real ads that carry these appliances through the night, cheapest first.
  const lasting = useMemo(() => {
    if (!current.loads.length) return [];
    return market.ads
      .filter((a) => a.batteryKwh !== null && a.inverter.kw !== null && a.priceNgn !== null)
      .map((a) => ({ ad: a, r: simulate({ inverterKw: a.inverter.kw, batteryKwh: a.batteryKwh, chemistry: a.chemistry, panelsW: a.panelsW ?? 0 }, current.loads) }))
      .filter(({ r }) => r.verdict === 'lasts')
      .sort((x, y) => (x.ad.priceNgn ?? 0) - (y.ad.priceNgn ?? 0))
      .slice(0, 3);
  }, [current.loads]);

  async function readAd(value: string) {
    setBusy('ad');
    setError(null);
    try {
      const reply = await post<ReadReply>('/api/read', value);
      setRead(reply);
      setHome(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  async function readHouse() {
    setBusy('house');
    setError(null);
    try {
      setHome(await post<HouseReply>('/api/household', house));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  const pick = (value: string) => {
    setText(value);
    void readAd(value);
  };

  const flags = read?.flags ?? [];
  const r = read?.reading;
  const whatsapp = encodeURIComponent(
    ['Before I pay, please confirm:', ...flags.map((f, i) => `${i + 1}. ${f.note}`), '', `Tilldawn's check: ${big}. ${note}`].join('\n'),
  );
  return (
    <Reveal as="section" className="tool" id="check">
      <div className="grid">
        <div>
          <Letters lines={['Your quote,', 'checked.']} className="d-tool" />
          <div className="controls">
            <div className="rise" style={{ ['--d' as string]: '120ms' }}>
              <label className="t-label" htmlFor="ad">The ad or quote</label>
              <textarea id="ad" className="field" rows={5} value={text} onChange={(e) => setText(e.target.value)}
                placeholder="Paste the installer’s text here, or a link to a Jiji.ng ad." />
              <div className="chips">
                <button className="chip" onClick={() => pick(EXAMPLE_QUOTE)}>An example quote</button>
                {liveAds.map((url, i) => (
                  <button className="chip" key={url} onClick={() => pick(url)}>Real Jiji ad {i + 1}</button>
                ))}
                <button className="chip" onClick={() => pick(OWN_WALL)}>The builder’s own wall</button>
              </div>
              <p style={{ margin: '1em 0 0' }}>
                <button className="link t-cta" disabled={busy !== null || text.trim().length < 20} onClick={() => readAd(text)}>
                  {busy === 'ad' ? <><span className="pulse" />Reading</> : <>Read it <span className="arrow">↗</span></>}
                </button>
              </p>
            </div>

            <div className="result rise" style={{ ['--d' as string]: '200ms' }} aria-live="polite">
              <div className="t-big">{big}</div>
              <p className="t-note" style={{ margin: '0.9em 0 0' }}>{note}</p>
              {!read && !home && (
                <p className="t-note" style={{ margin: '0.6em 0 0', opacity: 0.75 }}>
                  Shown before you paste anything: a 4.2 kVA inverter with one 2.56 kWh lithium battery and three 450 W panels, running a fridge, two fans, a TV, a decoder and five bulbs.
                </p>
              )}
              {current.withoutAirConditioner && current.result && offBeforeDawn(current.result) && (
                <p className="t-note" style={{ margin: '0.6em 0 0' }}>
                  <span className="yellowline">Without the air conditioner:</span>{' '}
                  {offBeforeDawn(current.withoutAirConditioner) ? `still off at ${clock(current.withoutAirConditioner.offAt ?? '00:00')}.` : 'it lasts till dawn.'}
                </p>
              )}
            </div>

            <div className="rise" style={{ ['--d' as string]: '280ms', marginTop: '2.2em' }}>
              <label className="t-label" htmlFor="house">Your own house</label>
              <textarea id="house" className="field" rows={3} value={house} onChange={(e) => setHouse(e.target.value)}
                placeholder="In your own words: 2 fans all night, small freezer, TV till 11, AC from 10 to 5…" />
              <p style={{ margin: '1em 0 0' }}>
                <button className="link t-cta" disabled={busy !== null || house.trim().length < 3} onClick={readHouse}>
                  {busy === 'house' ? <><span className="pulse" />Reading</> : <>Run my house on it <span className="arrow">↗</span></>}
                </button>
              </p>
            </div>
            {error && <p className="error" role="alert">{error}</p>}
          </div>
        </div>

        <div className="panel rise" style={{ ['--d' as string]: '160ms' }}>
          <div className="t-label">{home ? 'Your house on this package' : read ? 'The appliances this ad promises, on its own battery' : 'An example night'}</div>
          <div className="meter">
            {read && <span>Ad read by {speed(read.call)} <i>on Fireworks Nexus</i></span>}
            {read?.storedOn && <span><i>The reader could not be reached just now, so this is the reading Fireworks Nexus gave on 19 December 2026.</i></span>}
            {read?.source && <span><i>{read.source.title}, {read.source.place}{read.source.savedOn ? ' · text as collected on 18 December' : ' · fetched from Jiji.ng just now'}</i></span>}
            {home && <span>House read by {speed(home.call)}</span>}
            {!read && !home && <span><i>No model call yet. Paste an ad and Fireworks Nexus reads it.</i></span>}
          </div>
          <div style={{ marginTop: '1em' }}>
            {chartResult ? <NightChart result={chartResult} /> : <p className="t-note">There is nothing to draw until the battery size is known and there is something to run.</p>}
          </div>

          <div className="specs" style={{ marginTop: '1.2em' }}>
            <div className="spec"><small>Inverter</small><b>{r ? (r.inverter.value !== null ? `${r.inverter.value} ${r.inverter.unit ?? ''}` : 'not stated') : '4.2 kVA'}</b></div>
            <div className="spec"><small>Battery{read?.batteryTypeAssumed ? ' (type assumed)' : ''}</small><b>{system.batteryKwh !== null ? `${kwh(system.batteryKwh)} ${system.chemistry}` : 'not stated'}</b></div>
            <div className="spec"><small>Panels</small><b>{system.panelsW ? `${system.panelsW.toLocaleString()} W` : 'not stated'}</b></div>
          </div>
          {current.loads.length > 0 && (
            <p className="t-note" style={{ margin: '0.9em 0 0' }}>
              <b>Running:</b> {current.loads.map((l) => `${l.count > 1 ? `${l.count} × ` : ''}${l.name} (${l.watts} W)`).join(', ')}.
              {current.unknown.length > 0 && <> <b>Left out:</b> {current.unknown.join(', ')}.</>}
            </p>
          )}
          {current.result?.missing.map((m) => <p className="t-note" key={m} style={{ margin: '0.5em 0 0', opacity: 0.8 }}>{m}</p>)}

          {flags.length > 0 && (
            <div style={{ marginTop: '1.3em' }}>
              <div className="t-label" style={{ borderBottom: '1.5px solid var(--ink)', paddingBottom: '0.45em' }}>
                {flags.length} thing{flags.length > 1 ? 's' : ''} to ask the seller
              </div>
              {flags.map((f, i) => (
                <div className="flag" key={i}>
                  <span className={`tag ${f.by === 'check' ? 'check' : ''}`}>{f.kind === 'contradiction' ? 'conflict' : f.kind}</span>
                  <span>{f.note}{f.quote ? <> <q>{f.quote}</q></> : null}</span>
                </div>
              ))}
              <p style={{ margin: '1em 0 0' }}>
                <a className="link" href={`https://wa.me/?text=${whatsapp}`} target="_blank" rel="noreferrer">
                  Send these questions on WhatsApp <span className="arrow">↗</span>
                </a>
              </p>
            </div>
          )}
          {read && flags.length === 0 && <p className="t-note" style={{ marginTop: '1.1em' }}><b>No flags.</b> The text states the inverter, the battery and the panels, and does not contradict itself.</p>}

          {lasting.length > 0 && (
            <div style={{ marginTop: '1.5em' }}>
              <div className="t-label" style={{ borderBottom: '1.5px solid var(--ink)', paddingBottom: '0.45em' }}>
                Cheapest of {market.summary.adsRead} real ads that last the night with these appliances
              </div>
              {lasting.map(({ ad }) => (
                <div className="flag" key={ad.url} style={{ gridTemplateColumns: '1fr auto' }}>
                  <span><b>{naira(ad.priceNgn)}</b> · {ad.inverter.value} {ad.inverter.unit}, {kwh(ad.batteryKwh ?? 0)} {ad.chemistry}{ad.panelsW ? `, ${ad.panelsW.toLocaleString()} W panels` : ', no panels listed'} · {ad.place}</span>
                  <a className="chip" href={ad.url} target="_blank" rel="noreferrer">Open the ad ↗</a>
                </div>
              ))}
            </div>
          )}
          {current.loads.length > 0 && lasting.length === 0 && (
            <p className="t-note" style={{ marginTop: '1.2em' }}><b>None of the {market.summary.adsRead} ads we read lasts the night with these appliances.</b></p>
          )}
        </div>
      </div>
    </Reveal>
  );
}
