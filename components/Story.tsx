'use client';
import { useEffect, useRef, useState } from 'react';
import { Letters } from './Letters.tsx';
import { Scene } from './Scene.tsx';

const STEPS = [
  {
    name: 'Read',
    text: 'Fireworks Nexus reads the ad the way a careful buyer would: inverter, battery, panels, every appliance it promises, and anything missing or said two ways.',
    icon: <path d="M14 8h22l10 10v34H14Z M36 8v10h10 M21 28h18 M21 36h18 M21 44h11" />,
  },
  {
    name: 'Run',
    text: 'A simulator then runs those appliances on that battery in 15-minute steps, from 6 p.m. until the sun is back. Every assumption is a named value you can read.',
    icon: <path d="M8 10h44v40H8Z M14 30c5-16 10-16 16 0s11 16 16 0" />,
  },
  {
    name: 'Compare',
    text: 'Seventy real ads have already been read the same way. Tell it what your house runs and it shows which of them last till dawn, cheapest first.',
    icon: <path d="M6 18h44v24H6Z M50 25h5v10h-5 M16 25v10 M26 25v10 M36 25v10" />,
  },
] as const;

/** Three steps that change as the reader scrolls through a tall, pinned section. */
export function Story() {
  const ref = useRef<HTMLElement | null>(null);
  const [step, setStep] = useState(0);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const el = ref.current;
      if (!el) return;
      const box = el.getBoundingClientRect();
      if (box.top < window.innerHeight * 0.8) setShown(true);
      const room = box.height - window.innerHeight;
      if (room <= 0) return;
      const progress = Math.min(0.999, Math.max(0, -box.top / room));
      setStep(Math.floor(progress * STEPS.length));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const goTo = (i: number) => {
    const el = ref.current;
    if (!el) return;
    const room = el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: el.offsetTop + (room * (i + 0.5)) / STEPS.length, behavior: 'smooth' });
  };

  return (
    <section ref={ref} className={`story ${shown ? 'shown' : ''}`} id="how">
      <div className="stick">
        <div className="copy">
          <Letters lines={['Follow', 'the night']} className="d-story" dot />
          <div className="steps rise" style={{ ['--d' as string]: '160ms' }}>
            {STEPS.map((s, i) => (
              <div key={s.name} style={{ display: 'contents' }}>
                {i > 0 && <span className="wire" />}
                <button className={`step ${i === step ? 'on' : ''}`} onClick={() => goTo(i)} aria-pressed={i === step}>
                  <svg viewBox="0 0 60 60" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round">{s.icon}</svg>
                  <b>{s.name}</b>
                </button>
              </div>
            ))}
          </div>
          <hr />
          <div className="texts t-step">
            {STEPS.map((s, i) => (
              <p key={s.name} className={i === step ? 'on' : ''} aria-hidden={i !== step}>{s.text}</p>
            ))}
          </div>
        </div>
        <div className="art">
          <div className={step === 0 ? 'on' : ''}><Scene phase="dusk" lit className="settle" /></div>
          <div className={step === 1 ? 'on' : ''}><Scene phase="night" lit={false} /></div>
          <div className={step === 2 ? 'on' : ''}><Scene phase="dawn" lit={false} /></div>
        </div>
      </div>
    </section>
  );
}
