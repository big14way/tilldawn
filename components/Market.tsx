'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { clock, kwh, naira } from '@/lib/format.ts';
import { market, type MarketAd } from '@/lib/market.ts';

type Tab = 'off' | 'lasts' | 'nobattery' | 'all';
interface LiveRow {
  url: string;
  savedOn?: string | null;
  error?: string;
  place?: string | null;
  priceNgn?: number | null;
  model?: string;
  ms?: number;
  tokensPerSecond?: number | null;
  inverter?: string | null;
  batteryKwh?: number | null;
  panelsW?: number | null;
  appliances?: number;
  flags?: number;
  verdict?: string;
  offAt?: string | null;
  offBeforeDawn?: boolean;
  atMs: number;
  storedOn?: string | null;
}

const verdictPill = (verdict: string | undefined, offAt: string | null | undefined, dawn: boolean | undefined) => {
  if (verdict === 'lasts') return <span className="pill ok">Lasts till dawn</span>;
  if (verdict === 'overload') return <span className="pill off">Overload</span>;
  if (verdict === 'runs-out' && dawn && offAt) return <span className="pill off">Off at {clock(offAt)}</span>;
  if (verdict === 'runs-out') return <span className="pill ok">Lasts the night</span>;
  if (verdict === 'cannot-tell') return <span className="pill na">No battery size</span>;
  return <span className="pill na">No appliances listed</span>;
};

const pkg = (a: MarketAd) =>
  [a.inverter.value !== null ? `${a.inverter.value} ${a.inverter.unit ?? ''}`.trim() : 'inverter ?', a.batteryKwh !== null ? `${kwh(a.batteryKwh)} ${a.chemistry}` : 'battery size ?', a.panelsW ? `${a.panelsW.toLocaleString()} W panels` : 'panels ?'].join(' · ');

/** The 70 ads that were read, as a table, and a button that reads a dozen of them again while you watch. */
export function Market() {
  const [tab, setTab] = useState<Tab>('off');
  const [more, setMore] = useState(false);
  const [live, setLive] = useState<LiveRow[] | null>(null);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [doneMs, setDoneMs] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (tick.current) clearInterval(tick.current); }, []);

  const rows = useMemo(() => {
    const judged = market.ads.filter((a) => a.result && a.result.verdict !== 'cannot-tell');
    const pick: Record<Tab, MarketAd[]> = {
      off: judged.filter((a) => a.result!.offBeforeDawn),
      lasts: judged.filter((a) => !a.result!.offBeforeDawn),
      nobattery: market.ads.filter((a) => a.batteryKwh === null),
      all: market.ads,
    };
    return pick[tab].slice().sort((x, y) => (x.priceNgn ?? 9e12) - (y.priceNgn ?? 9e12));
  }, [tab]);
  const s = market.summary;

  async function readLive() {
    setRunning(true);
    setError(null);
    setLive([]);
    setDoneMs(null);
    setElapsed(0);
    const t0 = performance.now();
    tick.current = setInterval(() => setElapsed(performance.now() - t0), 50);
    try {
      const res = await fetch('/api/market-live', { method: 'POST' });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error ?? `The server answered ${res.status}.`);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.trim()) continue;
          const row = JSON.parse(line);
          if (row.type === 'ad') setLive((prev) => [...(prev ?? []), row as LiveRow]);
          if (row.type === 'done') setDoneMs(row.ms);
        }
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      if (tick.current) clearInterval(tick.current);
      setRunning(false);
    }
  }

  const liveOk = (live ?? []).filter((r) => !r.error);
  const storedCount = liveOk.filter((r) => r.storedOn).length;
  const allStored = liveOk.length > 0 && storedCount === liveOk.length;
  const shown = more ? rows : rows.slice(0, 8);
  return (
    <section className="market" id="market">
      <div className="bar">
        <div>
          <div className="t-label">Read a dozen of them again, live</div>
          <p className="t-note" style={{ margin: '0.4em 0 0', maxWidth: '36em' }}>
            Twelve of these ads go to Fireworks Nexus now, six at a time, and each row appears as its reading comes back. No reading is replayed.
          </p>
          <p style={{ margin: '0.8em 0 0' }}>
            <button className="link t-cta" onClick={readLive} disabled={running}>
              {running ? <><span className="pulse" />Reading</> : <>Read 12 ads now <span className="arrow">↗</span></>}
            </button>
          </p>
          {error && <p className="error" role="alert">{error}</p>}
          {doneMs !== null && liveOk.length > 0 && storedCount === 0 && (
            <p className="t-note" style={{ margin: '0.7em 0 0', maxWidth: '36em', opacity: 0.8 }}>
              {liveOk.some((r) => r.savedOn)
                ? `Jiji refuses requests from this server, so ${liveOk.filter((r) => r.savedOn).length} of these were read from the text collected on 18 December. Run the project on your own machine and it fetches each ad fresh.`
                : 'Each ad was fetched from Jiji.ng just now, then read.'}
            </p>
          )}
          {doneMs !== null && storedCount > 0 && (
            <p className="t-note" style={{ margin: '0.7em 0 0', maxWidth: '36em', opacity: 0.8 }}>
              {`${storedCount} of these rows show the reading Fireworks Nexus gave on 19 December because the reader could not be reached.`}
            </p>
          )}
        </div>
        {live && (
          <div style={{ textAlign: 'right' }}>
            <div className="timer">{allStored ? '–' : `${((doneMs ?? elapsed) / 1000).toFixed(1)} s`}</div>
            <div className="t-note">
              {doneMs !== null && storedCount > 0
                ? `${liveOk.length - storedCount} read now · ${storedCount} from 19 December`
                : `${live.length} of 12 read`}
              {doneMs !== null && liveOk.length ? ` · ${liveOk.filter((r) => r.offBeforeDawn).length} go off before dawn` : ''}
            </div>
          </div>
        )}
      </div>

      {live && live.length > 0 && (
        <div className="tblwrap"><table className="tbl tbl-live">
          <thead><tr><th>At</th><th>Model</th><th className="hide-sm">Speed</th><th>Package</th><th>Night</th><th className="n">Flags</th><th className="n">Price</th></tr></thead>
          <tbody>
            {live.map((r) => (
              <tr key={r.url} className="new">
                <td className="n c-at" data-label="at" style={{ textAlign: 'left' }}>{(r.atMs / 1000).toFixed(1)} s</td>
                {r.error ? (
                  <td colSpan={6}>{r.error} <a className="chip" href={r.url} target="_blank" rel="noreferrer">ad ↗</a></td>
                ) : (
                  <>
                    <td className="c-model" data-label="model">{r.model}</td>
                    <td className="hide-sm c-speed" data-label="speed">{r.tokensPerSecond ? `${r.tokensPerSecond} tok/s` : '–'}</td>
                    <td className="c-pkg" data-label="package">{[r.inverter ?? 'inverter ?', r.batteryKwh != null ? kwh(r.batteryKwh) : 'battery size ?', r.panelsW ? `${r.panelsW.toLocaleString()} W` : 'panels ?'].join(' · ')} <a className="chip" href={r.url} target="_blank" rel="noreferrer">ad ↗</a></td>
                    <td className="c-verdict">{verdictPill(r.verdict, r.offAt, r.offBeforeDawn)}</td>
                    <td className="n c-flags" data-label="flags">{r.flags}</td>
                    <td className="n c-price" data-label="price">{naira(r.priceNgn ?? null)}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table></div>
      )}

      <div className="bar" style={{ marginTop: live ? '2.4em' : '2em' }}>
        <div className="t-label">The {s.adsRead} ads, read on 19 December 2026</div>
        <div className="tabs" role="tablist">
          {([['off', `Off before dawn (${s.offBeforeDawn})`], ['lasts', `Last the night (${s.couldBeJudged - s.offBeforeDawn})`], ['nobattery', `No battery size (${s.batteryCapacityNotStated})`], ['all', `All (${s.adsRead})`]] as [Tab, string][]).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => { setTab(k); setMore(false); }}>{label}</button>
          ))}
        </div>
      </div>
      <div className="tblwrap"><table className="tbl tbl-ads">
        <thead><tr><th className="n" style={{ textAlign: 'left' }}>Price</th><th className="hide-sm">Place</th><th>Package, as the model read it</th><th>On its own promised appliances</th><th className="n hide-sm">Flags</th><th /></tr></thead>
        <tbody>
          {shown.map((a) => (
            <tr key={a.url}>
              <td className="n c-price" data-label="price" style={{ textAlign: 'left' }}><b>{naira(a.priceNgn)}</b></td>
              <td className="hide-sm c-place" data-label="place">{a.place}</td>
              <td className="c-pkg" data-label="package">{pkg(a)}</td>
              <td className="c-verdict">
                {verdictPill(a.result?.verdict, a.result?.offAt, a.result?.offBeforeDawn)}
                {a.result?.offBeforeDawn && a.withoutAirConditioner && !a.withoutAirConditioner.offBeforeDawn ? <span className="t-note" style={{ marginLeft: '0.6em', opacity: 0.75 }}>lasts without the AC</span> : null}
              </td>
              <td className="n hide-sm c-flags" data-label="flags">{a.flags.length}</td>
              <td className="n c-link"><a className="chip" href={a.url} target="_blank" rel="noreferrer">Open ↗</a></td>
            </tr>
          ))}
        </tbody>
      </table></div>
      {rows.length > 8 && (
        <p style={{ margin: '1em 0 0' }}>
          <button className="link t-cta" onClick={() => setMore(!more)}>{more ? 'Show fewer' : `Show all ${rows.length}`} <span className="arrow">{more ? '↑' : '↓'}</span></button>
        </p>
      )}
    </section>
  );
}
