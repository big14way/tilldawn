/**
 * The house at three moments of the night, drawn in SVG: dusk with the lights on, the small hours
 * with the lights out, and dawn. Used wherever the page needs a picture.
 */
type Phase = 'dusk' | 'night' | 'dawn';

const SKY: Record<Phase, [string, string, string]> = {
  dusk: ['#1b1a4a', '#c2567a', '#ffb347'],
  night: ['#05050f', '#0d0f2b', '#1a1f4d'],
  dawn: ['#3a5a9a', '#f0a37a', '#ffe3a1'],
};

export function Scene({ phase, lit, className = '' }: { phase: Phase; lit: boolean; className?: string }) {
  const [top, mid, low] = SKY[phase];
  const id = `${phase}-${lit ? 'on' : 'off'}`;
  const glass = lit ? '#ffca08' : phase === 'dawn' ? '#33426b' : '#0b0c1c';
  const wall = phase === 'night' ? '#15152d' : phase === 'dusk' ? '#2a2145' : '#4b4566';
  const roof = phase === 'night' ? '#0c0c1e' : '#191830';
  const ground = phase === 'night' ? '#07070f' : phase === 'dusk' ? '#17132b' : '#2b2c45';
  const stars: [number, number, number][] = [
    [90, 80, 2.2], [210, 150, 1.6], [330, 60, 1.8], [470, 120, 2.4], [610, 50, 1.5], [720, 170, 2], [850, 90, 1.7],
    [940, 200, 2.3], [150, 240, 1.4], [540, 230, 1.6], [780, 40, 1.4], [40, 180, 1.6], [400, 200, 1.3], [900, 30, 1.9],
  ];
  return (
    <svg className={className} viewBox="0 0 1000 760" preserveAspectRatio="xMidYMid slice" role="img"
      aria-label={phase === 'dusk' ? 'A house at dusk with its lights on' : phase === 'night' ? 'The same house in the small hours, lights out' : 'The same house at dawn'}>
      <defs>
        <linearGradient id={`sky-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="0.62" stopColor={mid} />
          <stop offset="1" stopColor={low} />
        </linearGradient>
        <radialGradient id={`glow-${id}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffca08" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffca08" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1000" height="760" fill={`url(#sky-${id})`} />
      {phase !== 'dawn' && stars.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#f8f4eb" opacity={phase === 'night' ? 0.9 : 0.45} />)}
      {phase === 'night' && <circle cx="820" cy="130" r="38" fill="#f8f4eb" opacity="0.92" />}
      {phase === 'night' && <circle cx="838" cy="120" r="34" fill="#0a0b22" />}
      {phase === 'dusk' && <circle cx="170" cy="560" r="120" fill="#ffca08" opacity="0.9" />}
      {phase === 'dawn' && <circle cx="840" cy="560" r="110" fill="#fff3c4" opacity="0.95" />}
      {/* far trees */}
      <path d="M0 590 Q80 520 150 575 Q210 500 300 570 Q360 530 420 585 L420 760 L0 760Z" fill={ground} opacity="0.75" />
      <path d="M640 600 Q720 520 800 580 Q880 510 1000 590 L1000 760 L640 760Z" fill={ground} opacity="0.75" />
      {/* glow from the windows */}
      {lit && <ellipse cx="520" cy="560" rx="330" ry="150" fill={`url(#glow-${id})`} />}
      {/* house */}
      <polygon points="230,430 520,235 810,430 810,650 230,650" fill={wall} />
      <polygon points="200,440 520,220 840,440 800,440 520,262 240,440" fill={roof} />
      {/* panels on the roof slope */}
      <g>
        {[0, 1, 2, 3].map((k) => (
          <polygon key={k} points={`${548 + k * 58},${292 + k * 39} ${596 + k * 58},${325 + k * 39} ${596 + k * 58},${365 + k * 39} ${548 + k * 58},${332 + k * 39}`}
            fill={phase === 'dawn' ? '#5b7fc4' : '#27356b'} stroke="#0a0b1e" strokeWidth="3" />
        ))}
      </g>
      {/* windows and door */}
      <rect x="290" y="480" width="120" height="110" fill={glass} />
      <rect x="630" y="480" width="120" height="110" fill={glass} />
      <rect x="470" y="330" width="100" height="70" fill={glass} />
      <path d="M350 480 V590 M290 535 H410 M690 480 V590 M630 535 H750 M520 330 V400" stroke={wall} strokeWidth="6" />
      <rect x="480" y="510" width="80" height="140" fill={roof} />
      <circle cx="546" cy="584" r="5" fill={lit ? '#ffca08' : '#f8f4eb'} opacity="0.8" />
      {/* ground */}
      <rect y="650" width="1000" height="110" fill={ground} />
      <path d="M0 650 H1000" stroke="#000" strokeOpacity="0.25" strokeWidth="2" />
    </svg>
  );
}
