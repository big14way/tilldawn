# Tilldawn

Tilldawn reads a Nigerian solar installer's ad or quote, flags missing or conflicting specs, and simulates the appliances it promises hour by hour on its own battery, to show a household when the power will go off at night.

Built during the Fireworks Ultra-fast Buildathon (14–20 Dec 2026). Work in progress.

## What 70 public ads say (19 Dec 2026)

`scripts/measure.ts` read 70 public solar package ads from Jiji.ng through Fireworks Nexus (`auto`, open models only), six at a time, in 31 seconds. Each package was then run on the appliances its own ad promises.

| | Ads |
|---|---|
| Read | 70 |
| Do not state the battery capacity, so the running time cannot be worked out | 27 |
| State a battery and list appliances, so they could be judged | 28 |
| of those, the power goes off before 6 a.m. | 21 |
| of those, it still goes off with every air conditioner left out | 6 |
| of those, it lasts the night | 7 |
| Have at least one flag (missing figure, wrong unit, or two values for the same thing) | 51 |

The links, the specs the model extracted, the flags and each verdict are in [`data/market.json`](data/market.json). The sellers' own text is not in this repo.

How to read these numbers:

- The verdicts rest on the assumptions in `core/loads.ts` and `DEFAULTS` in `core/sim.ts`, which lean towards the seller: an unstated count is 1, an air conditioner of unstated size is 1 hp and runs four hours of the night, a freezer draws 60 W on average, and daytime appliances run one at a time around midday.
- The five ads in the answer key were checked by hand (all specs, appliances and flags right). The other 65 readings were spot-checked, not all verified.
- Model replies vary a little between runs, so the flag counts move by a few from run to run.

## What exists so far

- `core/sim.ts`: the simulator. It runs a household's appliances on a package (inverter, battery, panels) in 15-minute steps until the daily pattern repeats, then reports the 24 hours from 6 p.m.: when the power goes off, whether the inverter is overloaded, and whether the panels refill the battery. It makes no model calls; every assumption is a named value in `DEFAULTS`.
- `core/sim.test.ts`: tests whose expected results were worked out by hand.
- `core/read.ts`: the reader. It sends an ad or quote to Fireworks Nexus (`auto`) and gets back the inverter, battery, panels, promised appliances and flags as JSON, then checks the numbers in code: battery energy from volts × amp-hours × count, panel total from count × watts, and a flag for any figure a buyer needs that the text leaves out. It reports which model served the request and how long it took.
- `core/loads.ts`: the table that turns a promised appliance ("1.5 hp air conditioner", "small freezer") into watts, hours of use and start-up surge.
- `scripts/measure.ts`: reads every collected ad and writes `data/market.json`.
- `scripts/collect_ads.py`: collects the public ads.
- `core/household.ts`: reads a household's own description of its appliances, Pidgin included, into the same table.
- `app/`: the web page. Paste an ad or a Jiji.ng link, see the flags, the model that read it and its speed, and the night hour by hour; describe your own house and see the cheapest of the 70 ads that lasts for it; or have twelve ads fetched and read again while a timer runs.
- Tests for the readers and the table use canned replies, so they run without a key.

```sh
npm test   # needs Node 24 or newer, no install step
node --env-file=.env scripts/measure.ts   # needs a Nexus API key in FIREWORKS_API_KEY and the collected ads
```

```sh
pnpm install
cp .env.example .env   # put a Nexus API key in FIREWORKS_API_KEY
pnpm dev               # http://localhost:4317
```

## Not done yet

- A public deployment.
- The demo video.

## Licence

MIT
