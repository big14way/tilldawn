import { ImageResponse } from 'next/og';

export const alt = 'Tilldawn: will this solar package last the night?';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// The link preview: the question on yellow, with a strip of night that goes dark before dawn.
export default function Image() {
  const hours = ['6 p.m.', '9 p.m.', 'midnight', '3 a.m.', '6 a.m.'];
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: '#ffca08', color: '#090918', padding: 64, fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', fontSize: 40, fontWeight: 700 }}>Tilldawn</div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 132, fontWeight: 900, letterSpacing: -4, lineHeight: 1 }}>Light till dawn?</div>
          <div style={{ display: 'flex', fontSize: 40, marginTop: 24, maxWidth: 980 }}>Paste a solar installer’s ad. See what time the power goes off.</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', height: 56, border: '4px solid #090918' }}>
            <div style={{ display: 'flex', width: '75%', background: '#f8f4eb' }} />
            <div style={{ display: 'flex', width: '25%', background: '#090918', color: '#ffca08', fontSize: 26, fontWeight: 700, alignItems: 'center', justifyContent: 'center' }}>NO POWER</div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 26, marginTop: 10 }}>
            {hours.map((h) => (<div key={h} style={{ display: 'flex' }}>{h}</div>))}
          </div>
        </div>
      </div>
    ),
    size,
  );
}
