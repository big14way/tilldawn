# Tilldawn

Tilldawn reads a Nigerian solar installer's ad or quote, flags missing or conflicting specs, and simulates the appliances it promises hour by hour on its own battery, to show a household when the power will go off at night.

Built during the Fireworks Ultra-fast Buildathon (14–20 Dec 2026). Work in progress.

## What exists so far

- `core/sim.ts`: the simulator. It runs a household's appliances on a package (inverter, battery, panels) in 15-minute steps until the daily pattern repeats, then reports the 24 hours from 6 p.m.: when the power goes off, whether the inverter is overloaded, and whether the panels refill the battery. It makes no model calls; every assumption is a named value in `DEFAULTS`.
- `core/sim.test.ts`: 12 tests whose expected results were worked out by hand.

```sh
npm test   # needs Node 24 or newer, no install step
```

## Not done yet

- Reading ads and quotes with Fireworks Nexus.
- The web app.
- The measurement on public ads.

## Licence

MIT
