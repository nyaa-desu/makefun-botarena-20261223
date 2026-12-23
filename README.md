# BotArena — replayable sealed-bid duel arena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/nyaa-desu/makefun-botarena-20261223/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/nyaa-desu/makefun-botarena-20261223/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Two autonomous bot strategies bid on delivery orders in sealed-bid duels.
Watch a duel live, replay a loss order by order, run a round-robin league,
and compare two versions of your bot on identical tasks. Everything is
deterministic: the same seed and the same two bots always produce exactly
the same 60-entry duel log, proven by the log hash shown in 48px type on
the Arena and Replay screens.

## The discipline: sealed-bid delivery orders

- A duel has exactly **30 delivery orders**. Each needs **1–5 capacity
  units** and pays at most **8–28 points** (the ceiling).
- Each bot starts each playing with **24 capacity units**. Cost is
  **3 points per unit**.
- On every order both bots see the size, the ceiling and their own
  remaining capacity, then submit one hidden integer bid — or pass.
- A bid is valid only if **cost < bid ≤ ceiling** and the bot has enough
  capacity left. The **lowest valid bid wins**; on equal bids the fixed
  seat priority decides: **Seat A**. No valid bid: the order is unfilled.
- The winner spends the capacity and earns **bid − cost**.
- The same 30-order sequence is **played twice with seats swapped**
  (capacity resets). Higher total profit wins; equal totals are a draw.

## Screens

1. **Arena / live duel** — pick bot A, bot B and a seed; play order by
   order with both bids, the winner, capacity left and running score;
   play, pause, step forward and back. The 30-order strip shows both
   playings at a glance.
2. **Replay** — step through any finished duel from its seed; every row
   says why the order was won or lost, and the screen re-runs the duel
   live to prove the log hash reproduces.
3. **Leaderboard** — round-robin of all six built-in bots (15 pairings,
   each duel covering both seat orders), wins/draws/losses, league points
   (3 per win, 1 per draw) and average score.
4. **Version comparison** — Taktik v1 vs v2 against the same three
   opponents on the same seeds, with the total delta and the list of
   orders where the result changed.
5. **Developer page** — the bot interface, plus JSON export and import of
   a full duel log. Import re-runs the duel from seed + bots and rejects
   the file unless the reproduced hash matches.

## Built-in bots (all deterministic)

| Bot | Tag | Strategy |
| --- | --- | --- |
| Sprint | VOLUME | Bids cost+1 (cost+2 on rich orders) to win volume early |
| Marge | MARGIN | Asks for 65% of the headroom; wins less, earns more per win |
| Taktik v2 | ADAPTIVE | Prices profit density, skips thin orders when capacity is scarce, discounts late |
| Zufall-fix | SEEDED | Pseudo-random bid from hash(seed, order, seat) — wild, yet replays exactly |
| Ledger | STEADY | Steady 35% of headroom, never below cost+2, passes on thin orders |
| Sniper | VALUE | Only hunts rich orders (ceiling per unit ≥ 5), then bids cost+2 |

Taktik also ships as **v1** (flat scarcity surcharge) for the version
comparison: on the built-in test set v2 beats v1 by +11 points.

## Bot interface — add your own bot

A bot is one deterministic JavaScript function:

```js
// order = { id, units, ceiling }   units 1..5, ceiling 8..28
// state = { capacityLeft, ordersLeft, seat, playing, seed }
// Return an integer bid, or null to pass.
export const myBot = {
  id: 'my-bot', name: 'MyBot', tag: 'CUSTOM',
  bid(order, state) {
    const cost = 3 * order.units;
    const room = order.ceiling - cost;
    if (room <= 1 || state.capacityLeft < order.units) return null;
    return cost + Math.max(1, Math.round(room * 0.3));
  },
};
```

Add it to `BOTS` in `game/src/bots.js` and it joins the Arena, the league
and version comparisons automatically. The engine validates every bid, so
a bot can only lose by bidding badly. Deterministic only: no `Date`, no
`Math.random` — hash `state.seed + order.id` for replayable "random" bids
(see Zufall-fix).

## Determinism and the duel log

Orders come from a mulberry32 PRNG seeded by the duel seed. The log holds
all 60 entries (30 orders × 2 playings) with bids, winner, profit,
capacities and the reason each order fell. The short log hash is FNV-1a
over the canonical JSON of seed + bots + log. Export produces one JSON
document (`botarena-duel-log/v1`); import validates the schema, re-runs
the duel and checks the hash before accepting it.

## How to open

Static files, no build step, no network requests. Serve `game/` with any
static HTTP server and open it in desktop Chrome:

```sh
python3 -m http.server --directory game
# open http://localhost:8000/?screen=arena&seed=20261223&step=41
```

URL params: `screen=arena|replay|leaderboard|version|developer`,
`seed=…`, `a=<botId>`, `b=<botId>`, `step=1..60` — shareable replays.

## Layout

- `game/index.html` — page shell and styles
- `game/src/bots.js` — bot interface + six built-in bots (+ Taktik v1)
- `game/src/duel-engine.js` — seeded orders, sealed-bid rules, log hash
- `game/src/league-and-versions.js` — round-robin + version comparison
- `game/src/log-export-import.js` — JSON export/import with hash verify
- `game/src/render-arena.js`, `render-boards.js`, `ui-helpers.js`, `main.js`
- `tests/autotest.mjs` — `node tests/autotest.mjs` (23 engine checks)
- `main.ts` — writes `game/`, `screenshots/`, `dossier.json` to `/output`
  (`MAKEFUN_OUTPUT_DIR=out node main.ts` locally)
- `screenshots/` — 1-arena, 2-replay, 3-leaderboard, 4-version (1280×800)

## License

MIT — see `LICENSE`. No external libraries; everything is hand-written
except `vendor/makefun-game.ts`, make.fun's own dossier library from the
competition kit, used unchanged as the kit requires.
