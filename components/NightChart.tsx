import type { Result } from '@/core/sim.ts';

const X0 = 46;
const W = 900;
const TOP = 34;
const H = 300;
const STRIP = 366;
const STRIP_H = 52;
const COL = W / 24;
const LABELS: [number, string][] = [[0, '6 p.m.'], [3, '9 p.m.'], [6, 'midnight'], [9, '3 a.m.'], [12, '6 a.m.'], [15, '9 a.m.'], [18, 'noon'], [21, '3 p.m.'], [24, '6 p.m.']];

/** The 24 hours from 6 p.m.: battery level, the load it carries, and the stretches with no power. */
export function NightChart({ result }: { result: Result }) {
  const usable = result.usableKwh ?? 0;
  if (!usable || result.hours.length === 0) return null;
  // With no panels the battery is refilled from the grid by 6 p.m., so only the night half is drawn.
  const noSun = result.dailySolarKwh === 0;
  const span = noSun ? 12 : 24;
  const y = (kwh: number) => TOP + H - (Math.max(0, Math.min(usable, kwh)) / usable) * H;
  const start = (result.startOfNight ?? 1) * usable;
  const pts: [number, number][] = [[X0, y(start)], ...result.hours.slice(0, span).map((h, i): [number, number] => [X0 + (i + 1) * COL, y(h.batteryKwh)])];
  const line = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`).join(' ');
  const area = `${line} L${X0 + span * COL} ${TOP + H} L${X0} ${TOP + H} Z`;
  const peak = Math.max(1, ...result.hours.map((h) => h.loadW));
  const sunPeak = Math.max(1, ...result.hours.map((h) => h.solarW), peak);

  // Stretches without power, as [from, to] in hours after 6 p.m.
  const off: [number, number][] = [];
  result.hours.slice(0, span).forEach((h, i) => {
    if (h.minutesOff <= 0) return;
    const share = h.minutesOff / 60;
    const prevOff = i > 0 && result.hours[i - 1].minutesOff > 0;
    const from = prevOff ? i : i + 1 - share;
    const to = prevOff ? i + share : i + 1;
    const last = off[off.length - 1];
    if (last && Math.abs(last[1] - from) < 0.01) last[1] = to;
    else off.push([from, to]);
  });

  return (
    <svg className="chart" viewBox="0 0 960 470" role="img" aria-label="Battery level and load, hour by hour, from 6 p.m. to 6 p.m.">
      {/* night band, 6 p.m. to 6 a.m. */}
      <rect x={X0} y={TOP} width={COL * 12} height={H} fill="#090918" opacity="0.1" />
      <rect x={X0} y={TOP} width={W} height={H} fill="none" stroke="#090918" strokeWidth="1.5" />
      {/* sun on the panels */}
      {result.hours.some((h) => h.solarW > 0) && (
        <path
          d={result.hours.map((h, i) => `${i ? 'L' : 'M'}${(X0 + (i + 0.5) * COL).toFixed(1)} ${(TOP + H - (h.solarW / sunPeak) * H * 0.9).toFixed(1)}`).join(' ')}
          fill="none" stroke="#f8f4eb" strokeWidth="3" strokeDasharray="2 7" strokeLinecap="round"
        />
      )}
      {/* battery */}
      <path className="lvl" d={area} fill="#ffca08" />
      <path className="lvl" d={line} fill="none" stroke="#090918" strokeWidth="3.5" strokeLinejoin="round" />
      {/* no power */}
      {off.map(([a, b], i) => (
        <g key={i}>
          <rect x={X0 + a * COL} y={TOP} width={(b - a) * COL} height={H + STRIP_H + 32} fill="#090918" opacity="0.92" />
          {(b - a) * COL > 120 && (
            <text x={X0 + ((a + b) / 2) * COL} y={TOP + H / 2 + 8} textAnchor="middle" style={{ fill: '#ffca08', fontWeight: 750, fontSize: 24, letterSpacing: '0.04em' }}>
              NO POWER
            </text>
          )}
        </g>
      ))}
      {noSun && (
        <g>
          <rect x={X0 + 12 * COL} y={TOP} width={12 * COL} height={H} fill="#f8f4eb" opacity="0.5" />
          <text x={X0 + 18 * COL} y={TOP + H / 2 - 6} textAnchor="middle" style={{ fontSize: 19, fontWeight: 650 }}>No panels in this text.</text>
          <text x={X0 + 18 * COL} y={TOP + H / 2 + 20} textAnchor="middle" style={{ fontSize: 17 }}>Taken as refilled from the grid by 6 p.m.</text>
        </g>
      )}
      {/* dawn */}
      <path d={`M${X0 + 12 * COL} ${TOP - 14} V${STRIP + STRIP_H}`} stroke="#090918" strokeWidth="1.5" strokeDasharray="5 5" />
      <text x={X0 + 12 * COL + 8} y={TOP - 14} style={{ fontSize: 17, fontWeight: 700 }}>dawn</text>
      {/* load strip */}
      {result.hours.slice(0, span).map((h, i) => (
        <rect key={i} x={X0 + i * COL + 3} y={STRIP + STRIP_H - (h.loadW / peak) * STRIP_H} width={COL - 6} height={Math.max(1.5, (h.loadW / peak) * STRIP_H)} fill="#090918" opacity={h.minutesOff >= 60 ? 0 : 0.85} />
      ))}
      <text x={X0 - 8} y={TOP + 14} textAnchor="end" style={{ fontSize: 15, fontWeight: 600 }}>full</text>
      <text x={X0 - 8} y={TOP + H} textAnchor="end" style={{ fontSize: 15, fontWeight: 600 }}>0</text>
      <text x={X0 - 8} y={STRIP + STRIP_H} textAnchor="end" style={{ fontSize: 15, fontWeight: 600 }}>load</text>
      {LABELS.map(([i, label]) => (
        <text key={i} x={X0 + i * COL} y={STRIP + STRIP_H + 26} textAnchor={i === 0 ? 'start' : i === 24 ? 'end' : 'middle'} style={{ fontSize: 16, fontWeight: 600 }}>
          {label}
        </text>
      ))}
    </svg>
  );
}
