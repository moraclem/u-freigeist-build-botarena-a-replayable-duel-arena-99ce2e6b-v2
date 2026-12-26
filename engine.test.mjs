// Engine verification: determinism, invariants, counterfactual correctness,
// multi-seed league consistency, export/import hash round-trip.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runDuel, ordersFromSeed, counterfactualFor } from './game/duel-engine-counterfactual.js';
import { validateBid } from './game/bot-interface.js';
import { BOT_ROSTER, botById } from './game/bot-roster-learning-ev.js';
import { runMultiSeedLeague } from './game/leaderboard-multiseed.js';
import { compareBotVersions } from './game/version-compare-whatif.js';
import { exportDuelLog, exportDuelCsv, importDuelLog } from './game/duel-log-export-import.js';

test('determinism: same seed+bots => identical log and hash', () => {
  const a = runDuel('arena-7', botById('learner'), botById('expected-value'));
  const b = runDuel('arena-7', botById('learner'), botById('expected-value'));
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.match(a.hash, /^[0-9a-f]{12}$/);
});
test('orders: exactly 30, size 1-5, ceiling 8-28', () => {
  for (const seed of ['a', 'arena-7', 'xyz-99']) {
    const orders = ordersFromSeed(seed);
    assert.equal(orders.length, 30);
    for (const o of orders) { assert.ok(o.size >= 1 && o.size <= 5); assert.ok(o.ceiling >= 8 && o.ceiling <= 28); }
  }
});
test('invariants across roster: capacity, seat swap, scoring, draw rule', () => {
  for (const x of BOT_ROSTER) for (const y of BOT_ROSTER) if (x !== y) {
    const log = runDuel('inv-3', x, y);
    assert.equal(log.legs[0].seatA, x.id); assert.equal(log.legs[1].seatA, y.id);
    assert.deepEqual(log.legs[0].records.map((r) => r.order), log.legs[1].records.map((r) => r.order));
    for (const leg of log.legs) {
      assert.equal(leg.records.length, 30);
      for (const r of leg.records) {
        assert.ok(r.a.capacityAfter >= 0 && r.b.capacityAfter >= 0);
        if (r.winnerSeat) {
          const w = r.winnerSeat === 'A' ? r.a : r.b;
          assert.ok(w.valid); assert.equal(r.earned, w.bid - r.cost);
          assert.equal(w.capacityAfter, w.capacityBefore - r.order.size);
        } else { assert.ok(!r.a.valid && !r.b.valid); assert.equal(r.earned, 0); }
        if (r.a.valid && r.b.valid && r.a.bid === r.b.bid) assert.equal(r.winnerSeat, 'A');
      }
    }
    assert.equal(log.draw, log.totals[x.id] === log.totals[y.id]);
  }
});
test('invalid bids rejected with named reasons', () => {
  const order = { size: 2, ceiling: 20 }; // cost 6
  assert.equal(validateBid(6, order, 24).reason, 'at-or-below-cost');
  assert.equal(validateBid(21, order, 24).reason, 'above-ceiling');
  assert.equal(validateBid(10, order, 1).reason, 'capacity');
  assert.equal(validateBid('pass', order, 24).reason, 'pass');
  assert.equal(validateBid(7, order, 24).valid, true);
});
test('counterfactual minimum winning bid is truly minimal and legal', () => {
  for (const x of BOT_ROSTER) for (const y of BOT_ROSTER) if (x !== y) {
    const log = runDuel('cf-5', x, y);
    for (const leg of log.legs) for (const r of leg.records) for (const seat of ['A', 'B']) {
      const cf = counterfactualFor(r, seat);
      const mine = seat === 'A' ? r.a : r.b, theirs = seat === 'A' ? r.b : r.a;
      if (cf.maxWinningBid !== null) {
        // threshold bid is legal and wins; one point above it must NOT win
        assert.ok(validateBid(cf.maxWinningBid, r.order, mine.capacityBefore).valid);
        assert.ok(validateBid(cf.cheapestWinningBid, r.order, mine.capacityBefore).valid);
        if (theirs.valid) assert.ok(cf.maxWinningBid < theirs.bid || (cf.maxWinningBid === theirs.bid && seat === 'A'));
        const above = cf.maxWinningBid + 1;
        assert.ok(above > r.order.ceiling || (theirs.valid && (above > theirs.bid || (above === theirs.bid && seat === 'B'))));
      } else assert.ok(cf.impossible);
    }
  }
});
test('12-seed league: played counts, points, draws explicit and consistent', () => {
  const league = runMultiSeedLeague(BOT_ROSTER, 'arena-7', 12);
  assert.equal(league.totalDuels, 15 * 12);
  for (const row of league.rows) {
    assert.equal(row.played, 60);
    assert.equal(row.won + row.drawn + row.lost, 60);
    assert.equal(row.points, row.won * 3 + row.drawn);
  }
  assert.equal(league.rows.reduce((s, r) => s + r.drawn, 0), league.draws * 2);
});
test('what-if compare: deltas add up, changed orders carry deltas', () => {
  const bot = botById('adaptive-capacity');
  const cmp = compareBotVersions(bot, BOT_ROSTER.filter((b) => b.id !== bot.id).slice(0, 3), 'arena-7', { aggressionY: 1.6 });
  assert.equal(cmp.delta, cmp.totalY - cmp.totalX);
  assert.equal(cmp.perOpponent.reduce((s, p) => s + p.delta, 0), cmp.delta);
  assert.ok(cmp.changedOrders.length > 0);
  for (const c of cmp.changedOrders) assert.equal(c.delta, c.earnedY - c.earnedX);
});
test('export JSON+CSV, import verifies hash, tampered hash fails', () => {
  const log = runDuel('arena-7', botById('learner'), botById('expected-value'));
  const ok = importDuelLog(exportDuelLog(log), botById);
  assert.equal(ok.hashMatches, true); assert.equal(ok.rerunHash, log.hash);
  const tampered = exportDuelLog(log).replace(log.hash, '000000000000');
  assert.equal(importDuelLog(tampered, botById).hashMatches, false);
  assert.equal(exportDuelCsv(log).split('\n').length, 61);
});
