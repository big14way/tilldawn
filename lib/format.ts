/** "00:30" becomes "12:30 a.m."; "18:00" becomes "6 p.m.". */
export function clock(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h < 12 ? 'a.m.' : 'p.m.';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${hour} ${suffix}` : `${hour}:${String(m).padStart(2, '0')} ${suffix}`;
}

export const naira = (n: number | null): string => (n === null ? 'price not shown' : `₦${n.toLocaleString('en-NG')}`);

export const kw = (n: number): string => `${Number(n.toFixed(2))} kW`;
export const kwh = (n: number): string => `${Number(n.toFixed(2))} kWh`;

/** Hours and minutes between a clock time at night and 6 a.m. */
export function beforeDawn(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const t = h + m / 60;
  const left = t >= 18 ? 30 - t : 6 - t;
  if (left <= 0) return '';
  const hours = Math.floor(left);
  const minutes = Math.round((left - hours) * 60);
  return [hours ? `${hours} h` : '', minutes ? `${minutes} min` : ''].filter(Boolean).join(' ');
}
