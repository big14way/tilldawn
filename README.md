# Tilldawn

Tilldawn reads a Nigerian solar installer's ad or quote, flags missing or conflicting specs, and simulates the appliances it promises hour by hour on its own battery, to show a household when the power will go off at night.

- **Live:** https://tilldawn.vercel.app (no account, no wallet, no key needed)
- **Evidence:** 70 public ads read through Fireworks Nexus in 31 seconds; of the 28 that give enough to judge, 21 go off before 6 a.m. on the appliances their own ad promises. Every reading is in [`data/market.json`](data/market.json).
- **Demo video:** recorded on 19 Dec 2026 with the buildathon dashboard's built-in recorder (4 min 30 s, my own voice and face beside the live site) and selected for judging there. The dashboard gives no public link to a recording, so there is none to put here.

Built for the Fireworks Ultra-fast Buildathon (14–20 Dec 2026), Indie track, Nexus Auto with open-weight models only. First commit: 17 Dec 2026, 23:19 UTC.

## What is different

A solar sizing calculator asks the buyer to type an inverter size, a battery size and a load list into a form. A buyer who could do that would not need help. Tilldawn starts from what the buyer actually has, the seller's own wording ("5kva inverter, 2 units of 220ah tubular battery, will power AC and freezer, 24 hours light"), and from the household's own words, Pidgin included. A model turns both into numbers, code checks those numbers against each other, and a simulator with no model in it runs the night.

## Try it

On the live site, nothing to install:

1. Open https://tilldawn.vercel.app and scroll to **Your quote, checked.** Before you paste anything it shows an example night: the chart goes dark at 3 a.m. and the headline reads "Off at 3 a.m."
2. Click **An example quote**. In a few seconds you should see which model read it and at what speed, the flags (six 450 W panels make 2,700 W but the text says 3 kW; the battery is given in amp-hours with no voltage), and the verdict "Can't tell", because the battery size cannot be worked out from the text. Under the flags, **Send these questions on WhatsApp** opens WhatsApp with the flags written out as questions for the seller.
3. Click **The builder's own wall**. You should see 4.2 kVA, 2.56 kWh lithium and one flag: the panel wattage is missing.
4. Under **Your own house**, type `1 hp air conditioner from 10pm to 5am, 2 fans all night, TV till 11, 5 bulbs` and click **Run my house on it**. The headline changes to about "Off at 11:15 p.m.", the chart goes dark from then, and the list under it shows the cheapest of the 70 real ads that would last the night with those appliances. It runs on the package loaded in step 3.
5. Scroll to **Read a dozen of them again, live** and click **Read 12 ads now**. Twelve rows appear in about 5 to 10 seconds, each with the model that served it, its speed, and the verdict.

On your own machine, without a key (Node 24 or newer, no install step):

```sh
git clone https://github.com/big14way/tilldawn && cd tilldawn
npm test        # 46 tests: in a clean clone 45 pass and 1 is skipped (it needs dev/readings.json, which is not in the repository); they cover the simulator, readers, appliance table, the Jiji fetcher, the builder's own wall, the stored-readings fallback and the reader-error helper
```

Optional, with a Nexus API key:

```sh
pnpm install
cp .env.example .env    # put the key in FIREWORKS_API_KEY
pnpm dev                # http://localhost:4317 (if that port is taken: pnpm exec next dev -p 4400)
```

To repeat the 70-ad measurement, collect the ads first; their text is not in this repo:

```sh
python3 scripts/collect_ads.py                 # about 3 to 5 minutes, writes dev/ads-raw.json
node --env-file=.env scripts/measure.ts        # reads them through Nexus, writes data/market.json
```

Jiji's listings change daily, so a new run reads a different set of ads and its counts will differ from the table below.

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

The 21 packages that go off before dawn are priced from ₦706,800 to ₦21.5 million, with a median of ₦2.85 million. That is the money a buyer puts down for "24 hours light" that the package's own figures do not support.

The links, the specs the model extracted, the flags and each verdict are in [`data/market.json`](data/market.json). The sellers' own text is not in this repo.

How to read these numbers:

- The verdicts rest on the assumptions in `core/loads.ts` and `DEFAULTS` in `core/sim.ts`, which lean towards the seller: an unstated count is 1, an air conditioner of unstated size is 1 hp and runs four hours of the night, a freezer draws 60 W on average, and daytime appliances run one at a time around midday.
- Five ads were checked against an answer key written late on 17 Dec (UTC), before the reader's first commit on 19 Dec: all 15 specs, 41 appliances and 4 flags came back right, twice. The key was drawn up from the ad text by my AI coding assistant, separately from the Nexus reader. The expected answers and what the reader returned are in [`data/reader-check.json`](data/reader-check.json), without the sellers' text. Of the other 65 readings, a few were compared with the ad text the same way; most were not checked.
- In `data/market.json`, `collectedOn` is the day the ad text was collected (18 Dec); the model read all 70 on 19 Dec.
- Model replies vary a little between runs, so the flag counts move by a few from run to run.

## One real system: the builder's own

I have a 4.2 kVA SAKO inverter and one 25.6 V, 100 Ah lithium battery (2.56 kWh) at home. From 8 p.m. I run four 20 W bulbs and a fan in three rooms. Given that, Tilldawn puts the battery at 58% at 11 p.m. and 45% at midnight (52% and 36% on the nights a small fridge is on too). My battery meter shows 3 bars of 6 when I switch off between 11 p.m. and midnight. A bar is about a sixth of the battery, so this is a rough agreement, not a measurement. Left on, Tilldawn says the same load would empty the battery at about 3:15 a.m. The arithmetic is a test in `core/loads.test.ts` ("the builder's own wall").

## What ran where

| Claim | Where it ran | Proof |
|---|---|---|
| 70 ads read in 31 s, six requests at a time | My laptop against the Nexus API, 19 Dec 2026 | `data/market.json` (`summary`, and `model` and `ms` on each ad) |
| Models that served the reads: `deepseek-v4p1-flash-1214-ultrafast`, `glm-5p3`, `glm-5p3-flash` | Chosen by Nexus `auto`; the code never names a model | `core/nexus.ts`; the model name is shown on the page after every read |
| Reader correct on 5 ads with a separate answer key | My laptop, twice | `data/reader-check.json` (expected answers and the reader's output; sellers' text left out) |
| Simulator, appliance table, readers, Jiji fetcher | Anywhere, no key | `npm test` (46 tests, 1 skipped in a clean clone; reader tests use canned replies) |
| Pasted text and household description read live | Vercel, production | Steps 2 to 4 above |
| Twelve ads read live with a timer | Vercel, production | Step 5 above; 5.6 s when I ran it on 19 Dec |
| The builder's own wall | My house; simulator on my laptop | Section above and its test |

## Limits and what is not done

- Jiji.ng refuses requests from Vercel's servers (HTTP 403). On the live site, a link to one of the 70 listed ads, and the live read of twelve, use the text the server kept from 18 Dec 2026, and the page says so. A link to any other Jiji ad is refused with a message asking for the text to be pasted. On your own machine every ad is fetched fresh.
- When Fireworks Nexus cannot be reached from the live site (for example when the API key has ended), a link to one of the 70 listed ads, and the live read of twelve, show the reading Nexus gave on 19 Dec 2026, and the page says so on that answer. Pasted text and the "your own house" box need the reader and show a plain "cannot be reached" message. The stored readings are kept on the server and are not in this repository, same as the saved ad text.
- The saved ad text and the stored readings are two files that hold sellers' wording, so they are not in this repository. The live site is deployed from a folder that has them (`vercel deploy --prod`), and pushes to GitHub do not deploy (`vercel.json`). A deployment built from the repository alone would refuse links to the 70 listed ads and the live read of twelve.
- The simulator is a model of an average night, not a guarantee. Battery age, heat, a cloudy week and how appliances are really used all move the result. The page says to treat the time as a question for the installer.
- The appliance table is one set of typical Nigerian household figures. A buyer who states watts or hours overrides it.
- One real system has been compared with the prediction, with a six-bar meter. No independent households have used it yet.
- The demo video exists only in the buildathon dashboard; there is no public copy. In it, the clicks and typing on the live site were played by a small script so that I could read to the camera; every result shown is the live site's own response at that moment.
- The live site allows a limited number of reads per visitor every ten minutes.

## How this meets the brief

| The organisers ask for | Where it is met |
|---|---|
| "Build a new project with Fireworks Nexus during the event." | First commit 17 Dec 2026, 23:19 UTC; history in this repo. |
| "Show a working example that solves a concrete problem for a specific user." | The live site; "Try it" above. The user is a Nigerian household comparing solar quotes. |
| "Connect your coding agent to Fireworks Nexus." | Done on 19 Dec; every commit from `8bea63d` onwards except the README note `b3e23d9` was made with the coding agent on Nexus; before that it was not. See "Disclosures". |
| "Every project must demonstrate use of Nexus for meaningful work on the submitted project." | "What Nexus does here" below; `core/nexus.ts`, `core/read.ts`, `core/household.ts`, `scripts/measure.ts`. |
| "Show what you built, what happens when you run it, and any limits a judge should know about." | "Try it", "What ran where", "Limits and what is not done". |
| "Identify substantial prior work and credit third-party contributions." | "Disclosures" below. No prior work. |
| "Disclose material AI assistance." | "Disclosures" below. |
| "Public GitHub repository." | This repo, MIT licence. |
| "Show a real run, save the evidence, and distinguish measured results from estimates." | `data/market.json` is the saved run. Measured: read times, models, flags. Estimated: every running time, from the assumptions named above. |
| User value (40%): a clear user, a quantified benefit, assumptions made clear | 21 of 28 judgeable ads would leave the buyer in the dark before 6 a.m.; those 21 cost a median of ₦2.85 million. Checking a quote takes a few seconds and costs the buyer nothing. |
| Technical execution (30%): works end to end, awareness of failure cases | Reader output is re-checked in code; unknown appliances are listed, not guessed; an empty model reply and a blocked fetch each give a plain message instead of a wrong answer. |
| Documentation (5%): set up and reproduce | "Try it"; `.env.example`; Node 24 or newer; pnpm for the web app. |

## What Nexus does here

Every reading in this project is a Nexus call with the model set to `auto` and no closed-model key, so an open-weight model serves it.

- **Reading an ad.** `core/read.ts` sends the seller's text and gets back the inverter, battery, panels, promised appliances and flags as JSON. This is the step a form cannot do: ads write "5kwh inverter" for a 5 kVA inverter, give a battery as "220ah × 2" with no voltage, or state one battery size in the title and another in the body.
- **Reading a household.** `core/household.ts` turns "na 2 fan, small freezer and TV we dey use for night" into appliances with hours.
- **Reading the market.** Seventy ads in 31 seconds is what makes the comparison possible: a buyer's own appliances are run against every package, and the cheapest that lasts is shown. On a slower model this would be a batch job; here twelve ads are read while the visitor watches.

Without Nexus there is no reader, so there is nothing for the simulator to run. The simulator itself makes no model calls, so the same reading always gives the same night.

## Layout of the code

- `core/sim.ts`: the simulator. It runs appliances on a package (inverter, battery, panels) in 15-minute steps until the daily pattern repeats, then reports the 24 hours from 6 p.m. Every assumption is a named value in `DEFAULTS`.
- `core/read.ts`, `core/household.ts`, `core/nexus.ts`: the two readers and the Nexus client. The client reports which model served each request and how fast.
- `core/loads.ts`: the table that turns "1.5 hp air conditioner" or "small freezer" into watts, hours of use and start-up surge.
- `core/judge.ts`: runs a reading through the table and the simulator.
- `scripts/collect_ads.py`, `scripts/measure.ts`: collect the public ads, read them all, write `data/market.json`.
- `app/`, `components/`, `lib/`: the web page and its three API routes (Next.js). `lib/stored.ts` holds the stored readings and `lib/reader.ts` tells a reader failure apart from other errors.

## Disclosures

- **AI assistance and the coding agent.** Most of the code and this README were written by Claude Code, an AI coding agent, working to my direction. For most of the build week it ran on Anthropic's own model and was not connected to Nexus. On 19 Dec I connected Claude Code to Nexus with the Nexus CLI, with Nexus Auto limited to Fireworks-hosted open models (`nexus auto --providers fireworks`). Six commits were made that way on 19 Dec: `8bea63d` (tests for `lib/jiji.ts`), `efd4087` and `d14a7cd` (the "Send these questions on WhatsApp" link), `eedee1e` (the ad tables as stacked cards on phones), `fa6df52` (stored readings when the reader cannot be reached), and `e445870` (plain wording for stored rows and reader errors). Later commits made the same way: the README update that lists these, `1966874` (a higher per-visitor read limit on the live site), the README notes about it and about the demo video, and the commit that turned off deploys from GitHub pushes and corrected the test count. Everything else in the history was written on Anthropic's model. Inside the product and in the measurement, all model work is done by Nexus, as described above.
- **Prior work.** None. Everything here was written during the build week.
- **Data.** The 70 ads are public listings on Jiji.ng, collected on 18 Dec 2026. This repo holds links and the figures extracted from them, not the sellers' text.
- **Design.** The page layout follows Helioworks, a free Framer template. It was rebuilt from scratch; none of the template's files, images or text are used. The house illustrations are drawn in code for this project, and the photo of the battery and inverter is my own.
- **Fonts.** Anton and Hanken Grotesk, both under the SIL Open Font Licence.

## Licence

MIT
