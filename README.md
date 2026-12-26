# BotArena Counterfactual: every lost order shows the winning bid, 12-seed league, verified log import

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/moraclem/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b-v2/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/moraclem/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b-v2/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

A replayable sealed-bid duel arena for autonomous bots. Static, offline, no
build step, no network requests, no external fonts or scripts.

## Rules (implemented exactly, and shown on screen)

- 30 delivery orders per leg; each order is 1–5 units with a ceiling of 8–28 points.
- Each bot starts each leg with 24 capacity units. Cost is 3 points per unit.
- A bid is a hidden integer or pass. It is valid only when `cost < bid ≤ ceiling`
  and the bot still has enough capacity. Invalid bids are shown with their reason
  (at-or-below-cost, above-ceiling, capacity, pass).
- The lowest valid bid wins; seat A has fixed tie priority (labelled on screen).
- The winner spends capacity and earns `bid − cost`. No valid bid: nobody wins.
- The same 30 orders are played twice with seats swapped and capacity reset to 24.
  Higher total wins; equal totals are a draw.

## The counterfactual difference

Every order answers "what would have won?": the winning bid, the loser's margin,
and the minimum bid that would have taken the order — or an honest "no legal bid
could win" with the reason. Around that:

1. **Arena** — pick bot X/Y and a seed, step or play order by order; both sealed
   bids, validity chips, winner, capacity bars, running score, counterfactual panel.
2. **Replay** — reopen a finished duel from its seed; seed and short log hash in
   large type; step every order with the win/loss explanation.
3. **12-seed league** — round-robin over all 6 bots, 12 seeds per pair, both seat
   orders (180 duels); W/D/L with draws explicit, 3/1 league points, average score.
4. **Version compare (what-if)** — drag the aggression slider for version Y against
   the same 3 opponents on the same seeds; total delta plus every order whose bid
   or outcome flipped, with its delta.
5. **Developer** — a bot is one pure function `bidForOrder(bot, visibleState)`
   returning an integer bid or `"pass"` (`game/bot-interface.js`). Export the full
   duel log as JSON or CSV (`game/duel-log-export-import.js`); import re-runs
   seed + bots and verifies the log hash before replaying.

Six deterministic built-in bots: VolumeLow, MarginMax, AdaptiveCapacity
(capacity vs orders left), ExpectedValue, Learner (undercuts the rival's
winning-bid median), SeededDice (seeded pseudo-random).

Determinism: same seed + same bots ⇒ identical log and identical hash, always.

## Run it

Serve `game/` with any static server, e.g. `python3 -m http.server -d game 8080`,
then open the page. Screenshots are real captures of the running app
(`?shot=arena|replay|league|compare&seed=arena-7`).

Entry handoff: `node main.ts` copies `game/` + `screenshots/` to `/output` and
writes `dossier.json` via the vendored make.fun library (`vendor/makefun-game.ts`,
unchanged kit library). Locally: `MAKEFUN_OUTPUT_DIR=out node main.ts`.

Tests: `node --test engine.test.mjs` (determinism, invariants, counterfactual
threshold correctness, league consistency, export/import hash round-trip).
MIT licensed; no third-party code besides the vendored make.fun dossier library.
