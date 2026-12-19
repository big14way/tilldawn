import { Letters } from '@/components/Letters.tsx';
import { Market } from '@/components/Market.tsx';
import { Reveal } from '@/components/Reveal.tsx';
import { Scene } from '@/components/Scene.tsx';
import { Story } from '@/components/Story.tsx';
import { Tool } from '@/components/Tool.tsx';
import { market } from '@/lib/market.ts';

const REPO = 'https://github.com/big14way/tilldawn';

const Mark = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect width="24" height="24" fill="#090918" />
    <path d="M4 17a8 8 0 0 1 16 0Z" fill="#ffca08" />
    <rect x="4" y="18.5" width="16" height="2" fill="#f8f4eb" />
  </svg>
);

export default function Page() {
  const s = market.summary;
  return (
    <>
      <header className="nav">
        <a className="brand" href="#top"><Mark />Tilldawn</a>
        <nav className="links t-nav">
          <a href="#check">Check a quote</a>
          <a href="#market" className="hide-sm">The 70 ads</a>
          <a href="#questions" className="hide-sm">Questions</a>
          <a className="link" href={REPO} target="_blank" rel="noreferrer">Source <span className="arrow">↗</span></a>
        </nav>
      </header>

      <main id="top">
        <Reveal as="section" className="hero">
          <div className="copy">
            <Letters as="h1" lines={['Light', 'till dawn?']} />
            <div className="rows t-herolink rise" style={{ ['--d' as string]: '70ms' }}>
              <a className="row" href="#check"><span>Check a quote</span><span className="arrow">→</span></a>
              <a className="row" href="#check"><span>Run my house</span><span className="arrow">→</span></a>
              <a className="row" href="#market"><span>See 70 real ads</span><span className="arrow">→</span></a>
            </div>
          </div>
          <div className="art"><Scene phase="dusk" lit className="settle" /></div>
        </Reveal>

        <Tool />
        <Story />

        <Reveal as="section" className="split" id="findings">
          <div className="photo"><Scene phase="night" lit={false} /></div>
          <div>
            <Letters lines={['What 70', 'ads say.']} className="col" />
            <div className="items">
              <div className="item rise">
                <h3 className="t-h3"><span className="num">{s.batteryCapacityNotStated}</span> never say how big the battery is</h3>
                <p>They list “2 tubular batteries” or “lithium battery” with no kWh, and no volts and amp-hours. Without that number nobody can say how long the lights stay on.</p>
              </div>
              <div className="item rise" style={{ ['--d' as string]: '80ms' }}>
                <h3 className="t-h3"><span className="num">{s.offBeforeDawn} of {s.couldBeJudged}</span> go off before 6 a.m.</h3>
                <p>These state a battery and list what they power. Run on their own list, with an air conditioner on for only four hours, the battery is empty before dawn.</p>
              </div>
              <div className="item rise" style={{ ['--d' as string]: '160ms' }}>
                <h3 className="t-h3"><span className="num">{s.offBeforeDawnEvenWithoutAirConditioner}</span> still go off with the air conditioner left out</h3>
                <p>Fans, a freezer, a TV and lights are enough to empty them. The other {s.offBeforeDawn - s.offBeforeDawnEvenWithoutAirConditioner} last the night once the air conditioner is switched off.</p>
              </div>
              <div className="item rise" style={{ ['--d' as string]: '240ms' }}>
                <h3 className="t-h3"><span className="num">{s.readSeconds} s</span> to read all {s.adsRead}</h3>
                <p>Fireworks Nexus picked an open model for each ad, six at a time. Five of the readings were checked against answers written out before the reader existed. Most of the rest were not checked one by one.</p>
              </div>
            </div>
          </div>
        </Reveal>

        <Market />

        <Reveal as="section" className="split" id="wall">
          <div className="photo"><img src="/photos/own-wall.webp" alt="A wall-mounted lithium battery labelled 25.6 V 100 Ah 2.56 kWh beside a SAKO 4200 VA inverter" width={1314} height={1650} loading="lazy" style={{ objectPosition: '50% 40%' }} /></div>
          <div>
            <Letters lines={['My own', 'wall.']} className="col" />
            <div className="items">
              <div className="item rise">
                <h3 className="t-h3">2.56 kWh on the label</h3>
                <p>I built Tilldawn, and this is my own setup: a 4.2 kVA SAKO inverter and one 25.6 V, 100 Ah lithium battery. Tilldawn read those label lines and flagged the one thing they leave out, the panel wattage.</p>
              </div>
              <div className="item rise" style={{ ['--d' as string]: '80ms' }}>
                <h3 className="t-h3">Half gone by midnight</h3>
                <p>From 8 p.m. I run four 20 W bulbs and a fan in three rooms. Given that, Tilldawn puts the battery at 58% at 11 p.m. and 45% at midnight, or 52% and 36% on the nights a small fridge is on too. My battery meter shows 3 bars of 6 when I switch off, between 11 and 12. Each bar is about a sixth, so that is as close as the meter can say.</p>
              </div>
              <div className="item rise" style={{ ['--d' as string]: '160ms' }}>
                <h3 className="t-h3">Why I switch it off</h3>
                <p>Left on, the same bulbs and fans would empty the battery at about 3:15 a.m. So I turn the inverter off around midnight and back on at 6. The arithmetic behind these three numbers is a test in the repository.</p>
              </div>
            </div>
          </div>
        </Reveal>

        <Reveal as="section" className="split" id="questions">
          <div><Letters lines={['Questions.']} className="col" /></div>
          <div className="items" style={{ marginTop: 0 }}>
            <div className="item rise">
              <h3 className="t-q">What does the model do, and what is plain arithmetic?</h3>
              <p>The model reads: it turns a messy ad, or your own description of your house, into numbers and flags. The night itself is arithmetic you can check by hand, in 15-minute steps, with tests in the repository.</p>
            </div>
            <div className="item rise" style={{ ['--d' as string]: '70ms' }}>
              <h3 className="t-q">What does it assume?</h3>
              <p>A lithium battery gives 90% of its label and a lead-acid one 50%. The inverter loses 10% and draws 30 W for itself. A freezer averages 60 W, a fan 55 W, a 1 hp air conditioner 750 W for four hours of the night. Unstated counts are 1. The assumptions lean towards the seller.</p>
            </div>
            <div className="item rise" style={{ ['--d' as string]: '140ms' }}>
              <h3 className="t-q">Why does it say “can’t tell”?</h3>
              <p>Because the text gives no battery capacity. That is a result in itself: ask the seller for the kWh, or the volts and amp-hours of each battery, before you pay.</p>
            </div>
            <div className="item rise" style={{ ['--d' as string]: '210ms' }}>
              <h3 className="t-q">Is my text kept?</h3>
              <p>No. It is sent to Fireworks to be read and the answer comes back to this page. Nothing is stored, and the sellers’ ad text is not in the repository either: only links and the extracted numbers.</p>
            </div>
            <div className="item rise" style={{ ['--d' as string]: '280ms' }}>
              <h3 className="t-q">What can it get wrong?</h3>
              <p>Your appliances may draw more or less than the table says, and a cloudy week changes everything. Treat the time it gives as the question to put to the installer, not as a promise.</p>
            </div>
          </div>
        </Reveal>
      </main>

      <Reveal as="footer" className="foot">
        <div className="copy">
          <a className="big" href="#check">
            <Letters lines={['Check yours.']} />
            <span className="arrow">↗</span>
          </a>
          <div className="meta">
            <span className="brand"><Mark />Tilldawn</span>
            <a className="link" href="#top">Back to top <span className="arrow">↑</span></a>
            <a className="link" href={REPO} target="_blank" rel="noreferrer">Source on GitHub <span className="arrow">↗</span></a>
            <span style={{ fontWeight: 400 }}>Built by Godswill Idolor for the Fireworks Ultra-fast Buildathon.</span>
          </div>
        </div>
        <div className="art"><Scene phase="night" lit /></div>
      </Reveal>
    </>
  );
}
