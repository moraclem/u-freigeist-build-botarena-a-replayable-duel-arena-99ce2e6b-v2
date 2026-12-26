// Duel log export/import for developers: JSON (full log + hash) and CSV (one
// row per order). Import does not trust the file — it re-runs the duel from
// seed + bot ids and verifies the hash matches before showing the replay.
import { hashLog, runDuel } from './duel-engine-counterfactual.js';

export function exportDuelLog(log) {
  return JSON.stringify({ format: 'botarena-duel-log/v1', seed: log.seed, bots: log.bots, hash: log.hash, totals: log.totals, winnerId: log.winnerId, legs: log.legs }, null, 1);
}
export function exportDuelCsv(log) {
  const head = 'leg,order,size,ceiling,cost,bidA,validA,bidB,validB,winnerSeat,earned,scoreA,scoreB,capacityA,capacityB,maxWinningBidForLoser';
  const rows = log.legs.flatMap((leg) => leg.records.map((r) => {
    const loser = r.winnerSeat === 'A' ? 'B' : 'A';
    return [r.leg, r.n, r.order.size, r.order.ceiling, r.cost, r.a.bid, r.a.valid, r.b.bid, r.b.valid,
      r.winnerSeat ?? 'nobody', r.earned, r.scoreAfter.A, r.scoreAfter.B,
      r.a.capacityAfter, r.b.capacityAfter, r.counterfactual[loser].maxWinningBid ?? 'impossible'].join(',');
  }));
  return [head, ...rows].join('\n');
}
export function importDuelLog(jsonText, botById) {
  const data = JSON.parse(jsonText);
  if (data.format !== 'botarena-duel-log/v1') throw new Error('not a botarena-duel-log/v1 file');
  const rerun = runDuel(data.seed, botById(data.bots[0]), botById(data.bots[1]));
  const fileHash = hashLog(JSON.stringify({ seed: data.seed, bots: data.bots, orders: rerun.orders, legs: data.legs, totals: data.totals, winnerId: data.winnerId, draw: data.winnerId === null }));
  return { log: rerun, claimedHash: data.hash, rerunHash: rerun.hash, fileHash, hashMatches: data.hash === rerun.hash && fileHash === rerun.hash };
}
