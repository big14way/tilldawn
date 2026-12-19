# Tilldawn

Tilldawn reads a Nigerian solar installer's ad or quote, flags missing or conflicting specs, and simulates the appliances it promises hour by hour on its own battery, to show a household when the power will go off at night.

Built during the Fireworks Ultra-fast Buildathon (14–20 Dec 2026). Work in progress.

## What exists so far

- `core/sim.ts`: the simulator. It runs a household's appliances on a package (inverter, battery, panels) in 15-minute steps until the daily pattern repeats, then reports the 24 hours from 6 p.m.: when the power goes off, whether the inverter is overloaded, and whether the panels refill the battery. It makes no model calls; every assumption is a named value in `DEFAULTS`.
- `core/sim.test.ts`: 12 tests whose expected results were worked out by hand.
- `core/read.ts`: the reader. It sends an ad or quote to Fireworks Nexus (`auto`) and gets back the inverter, battery, panels, promised appliances and flags as JSON, then checks the numbers in code: battery energy from volts × amp-hours × count, panel total from count × watts, and a flag for any figure a buyer needs that the text leaves out. It reports which model served the request and how long it took.
- `core/read.test.ts`: 8 tests for the parsing and the checks. They use canned replies, so they run without a key.

```sh
npm test   # needs Node 24 or newer, no install step
```

## Not done yet

- Running the reader on real ads (it needs a Nexus API key in `FIREWORKS_API_KEY`).
- The web app.
- The measurement on public ads.

## Licence

MIT
