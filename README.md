# BotArena — a replayable duel arena for autonomous bots

[![make.fun bounty](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/algifarri/makefun-u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/algifarri/makefun-u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

**BotArena** is a complete browser app where autonomous bot strategies
compete in replayable sealed-bid duels, built for the
[make.fun BotArena bounty](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b).
Watch a duel order by order, replay a loss from its seed, run the
round-robin leaderboard, and diff two versions of your bot on identical
opponents and seeds. Static files, no build step, no network requests,
no libraries.

## Open the app

```sh
node serve.ts        # then open http://localhost:8080
```

Any static file server over `game/` works too (ES modules do not load
from a double-clicked `file://` page in Chrome).

## The duel

- Exactly **30 delivery orders**; each needs **1–5 capacity units** and
  has a price ceiling of **8–28 points**.
- Each bot starts **each playing with 24 capacity units**.
- On every order both bots see the order size, the ceiling and their own
  remaining capacity, then submit one hidden integer bid or pass.
- A bid is valid only **above cost (3 points per capacity unit)**, at or
  below the ceiling, with enough capacity left.
- The **lowest valid bid wins**; equal bids go to the fixed **Seat 1
  priority** (shown on every screen). No valid bid: the order goes to
  nobody. The winner spends the capacity and earns **bid − cost**.
- The same order sequence is played **twice with the seats swapped**.
  Higher total wins the duel; equal totals are a draw.
- **Determinism:** the same seed and the same two bots always produce
  exactly the same duel log. The seed and a short hash of the log are
  shown large on the Arena and Replay screens.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play, pause,
   step forward and back through all 60 orders with both bids, the
   winner, capacity left and running score visible.
2. **Replay** — open any finished duel from its seed, step every order,
   read why it was won or lost, and verify determinism by re-running.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both
   seat orders), wins/draws/losses, league points (3 per win, 1 per
   draw) and average score.
4. **Version comparison** — version X vs version Y against the same
   three opponents on the same seeds, with the total difference and the
   list of orders where the result changed.
5. **Developer** — the bot interface, plus JSON export and import of a
   full duel log (import re-checks the log hash; tampering is refused).

Built-in bots: **Sprint** (bids low to win volume), **Marge** (bids
ceiling−1 for margin), **Taktik v1/v2** (adapts to remaining capacity
and orders left; v2 adds efficiency pricing) and **Zufall-fix** (seeded
pseudo-random). All deterministic.

## Bot interface

A bot is a JavaScript object whose `decideBid(visibleState)` returns one
hidden integer bid, or `null` to pass. It receives only what it may see:

```js
import { defineBot } from "./game/src/bot-interface-visible-state.js";

export const myBot = defineBot({
  id: "my-bot", name: "MyBot", version: "v1",
  blurb: "Bids 3 under the ceiling.",
  decideBid(visibleState) {
    const { orderCapacity, priceCeiling, cost,
            myCapacityLeft, ordersLeft, seat, random } = visibleState;
    if (myCapacityLeft < orderCapacity) return null; // pass
    if (priceCeiling - cost < 4) return null;          // margin too thin
    return priceCeiling - 3;                           // integer bid
  },
});
```

`visibleState`: `orderIndex` (0–29), `ordersLeft`, `orderCapacity`
(1–5), `priceCeiling` (8–28), `cost` (3 × capacity), `myCapacityLeft`
(starts at 24 each playing), `myScore`, `seat` (1 wins ties) and
`random` (deterministic value in [0, 1) derived from the duel seed, so
seeded bots replay exactly).

## Add a bot

Define it with `defineBot` (see
`game/src/reference-bots-sprint-marge-taktik-zufall.js`) and add it to
the `REFERENCE_BOTS` list there. It immediately appears in Arena,
Replay, Leaderboard and Version comparison — every screen is driven by
the same engine (`game/src/duel-engine-seeded-orders-and-hash.js`).

## Layout

`game/src/` — one job per file: `bot-interface-visible-state.js` the
bot interface + bid validation, `reference-bots-….js` the five built-in
bots, `duel-engine-seeded-orders-and-hash.js` orders, playings, winner,
log hash, `duel-log-export-import-json.js` export/import/verify,
`leaderboard-round-robin-and-version-comparison.js` league + version
diff, `app-screens-….js` the five screens, `main.js` boot + wiring.
`main.ts` (Node 22) hands in `game/` + `screenshots/` and writes
`dossier.json` via the kit's `vendor/makefun-game.ts`, unchanged.

MIT licensed — see `LICENSE`. All code is original, standard library
only, no external assets, fonts, scripts or network requests.
