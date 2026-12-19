import data from '@/data/market.json';
import type { Chemistry } from '@/core/sim.ts';

export interface MarketAd {
  url: string;
  place: string | null;
  priceNgn: number | null;
  collectedOn: string;
  model: string;
  ms: number;
  inverter: { value: number | null; unit: string | null; kw: number | null };
  batteryKwh: number | null;
  chemistry: Chemistry;
  batteryTypeAssumed: boolean;
  panelsW: number | null;
  appliances: { name: string; count: number; size: string | null }[];
  notSimulated: string[];
  promisesRunningTime: boolean;
  flags: { kind: string; field: string; note: string; by: string }[];
  result: { verdict: string; offAt: string | null; offBeforeDawn: boolean; hoursOff: number; usableKwh: number | null; dailyNeedKwh: number; dailySolarKwh: number } | null;
  withoutAirConditioner: { verdict: string; offAt: string | null; offBeforeDawn: boolean } | null;
}

export interface MarketSummary {
  adsRead: number;
  readSeconds: number | null;
  parallelRequests: number;
  models: string[];
  batteryCapacityNotStated: number;
  noAppliancesListed: number;
  couldBeJudged: number;
  offBeforeDawn: number;
  overload: number;
  lasts: number;
  offBeforeDawnEvenWithoutAirConditioner: number;
  adsWithAFlag: number;
}

export const market = data as unknown as { summary: MarketSummary; ads: MarketAd[] };
