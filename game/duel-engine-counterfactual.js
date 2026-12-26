// BotArena duel engine + counterfactuals. Pure and deterministic: the same
// seed and the same two bots always produce the identical log and log hash.
// Rules: 30 orders, size 1-5, ceiling 8-28, cost 3/unit, 24 capacity per leg,
// lowest valid bid wins, seat A wins ties (shown on screen), winner spends
// capacity and earns bid-cost, the same 30 orders replay with seats swapped.
import { bidForOrder, validateBid, visibleStateFor } from './bot-interface.js';

export const ORDERS_PER_LEG = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const PRIORITY_SEAT = 'A';

export function seedToInt(seed) {
  let h = 2166136261;
  for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rngFromSeed(seed) {
  let a = seedToInt(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function ordersFromSeed(seed) {
  const next = rngFromSeed(`orders:${seed}`);
  return Array.from({ length: ORDERS_PER_LEG }, (_, i) => ({
    n: i + 1, size: 1 + Math.floor(next() * 5), ceiling: 8 + Math.floor(next() * 21),
  }));
}
export function hashLog(text) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')).slice(0, 12);
}

// What WOULD have won this order for one side, given the opponent's actual bid?
// This is the counterfactual panel: winning bid, loss margin, minimum winning
// bid, and an honest "impossible" when ceiling/capacity leave no legal winner.
export function counterfactualFor(record, seat) {
  const mine = seat === 'A' ? record.a : record.b;
  const theirs = seat === 'A' ? record.b : record.a;
  const cost = COST_PER_UNIT * record.order.size;
  const won = record.winnerSeat === seat;
  // Threshold = the HIGHEST bid that still wins: match the rival only with
  // seat-A priority, otherwise undercut by one; vs no valid bid, the ceiling.
  let threshold = theirs.valid
    ? (seat === PRIORITY_SEAT ? theirs.bid : theirs.bid - 1)
    : record.order.ceiling;
  let impossible = null;
  if (threshold <= cost) impossible = `no legal bid beats ${theirs.bid} — floor is cost+1 = ${cost + 1}`;
  else if (record.order.ceiling <= cost) impossible = `ceiling ${record.order.ceiling} ≤ cost ${cost} — no legal bid exists`;
  else if (mine.capacityBefore < record.order.size) impossible = `needs ${record.order.size} capacity, only ${mine.capacityBefore} left`;
  if (impossible) threshold = null;
  const margin = mine.valid && theirs.valid ? mine.bid - theirs.bid : null;
  return {
    seat, won, winningBid: record.winnerSeat ? (record.winnerSeat === 'A' ? record.a.bid : record.b.bid) : null,
    myBid: mine.bid, opponentBid: theirs.bid, margin,
    maxWinningBid: threshold, cheapestWinningBid: threshold === null ? null : cost + 1, impossible,
    verdict: won
      ? `won by ${theirs.valid ? theirs.bid - mine.bid : 'walkover'}${theirs.valid && theirs.bid === mine.bid ? ' (seat A priority)' : ''}`
      : impossible ? `could not win: ${impossible}`
      : `any bid ≤ ${threshold} would have won${mine.valid ? ` — lost by ${margin}` : ''}`,
  };
}

function playLeg(seed, leg, orders, botA, botB, params) {
  const cap = { A: START_CAPACITY, B: START_CAPACITY };
  const score = { A: 0, B: 0 };
  const history = [];
  const records = orders.map((order, i) => {
    const mk = (bot, seat, opp) => bidForOrder(bot, visibleStateFor({
      seed, leg, orderIndex: i, order, capacity: cap[seat], opponentCapacity: cap[opp],
      score: score[seat], opponentScore: score[opp], seat, history,
    }), params?.[bot.id]);
    const bidA = mk(botA, 'A', 'B'), bidB = mk(botB, 'B', 'A');
    const va = validateBid(bidA, order, cap.A), vb = validateBid(bidB, order, cap.B);
    let winnerSeat = null;
    if (va.valid && vb.valid) winnerSeat = bidA <= bidB ? 'A' : 'B'; // seat A priority on ties
    else if (va.valid) winnerSeat = 'A';
    else if (vb.valid) winnerSeat = 'B';
    const cost = COST_PER_UNIT * order.size;
    const before = { ...cap }, scoreBefore = { ...score };
    let earned = 0;
    if (winnerSeat) { cap[winnerSeat] -= order.size; earned = (winnerSeat === 'A' ? bidA : bidB) - cost; score[winnerSeat] += earned; }
    const rec = {
      leg, n: order.n, order, cost, winnerSeat, earned,
      a: { botId: botA.id, bid: bidA, ...va, capacityBefore: before.A, capacityAfter: cap.A },
      b: { botId: botB.id, bid: bidB, ...vb, capacityBefore: before.B, capacityAfter: cap.B },
      scoreAfter: { ...score }, scoreBefore,
      reason: !winnerSeat ? 'no valid bid — order goes to nobody'
        : va.valid && vb.valid && bidA === bidB ? `tie at ${bidA} — seat A priority wins`
        : `${winnerSeat === 'A' ? botA.name : botB.name} lowest valid bid wins`,
    };
    rec.counterfactual = { A: counterfactualFor(rec, 'A'), B: counterfactualFor(rec, 'B') };
    history.push({ winningBid: winnerSeat ? (winnerSeat === 'A' ? bidA : bidB) : null, winnerSeat, size: order.size, ceiling: order.ceiling });
    return rec;
  });
  return { leg, seatA: botA.id, seatB: botB.id, records, score, capacityLeft: cap };
}

// Full duel: leg 1 as drawn, leg 2 same orders with seats swapped, capacity reset.
export function runDuel(seed, botX, botY, params) {
  const orders = ordersFromSeed(seed);
  const legs = [playLeg(seed, 1, orders, botX, botY, params), playLeg(seed, 2, orders, botY, botX, params)];
  const totals = {
    [botX.id]: legs[0].score.A + legs[1].score.B,
    [botY.id]: legs[0].score.B + legs[1].score.A,
  };
  const winnerId = totals[botX.id] === totals[botY.id] ? null
    : totals[botX.id] > totals[botY.id] ? botX.id : botY.id;
  const log = { seed: String(seed), bots: [botX.id, botY.id], orders, legs, totals, winnerId, draw: winnerId === null };
  log.hash = hashLog(JSON.stringify({ ...log, hash: undefined }));
  return log;
}
export function explainOrder(record, nameOf) {
  const cf = record.winnerSeat ? record.counterfactual[record.winnerSeat === 'A' ? 'B' : 'A'] : null;
  return `${record.reason}. ${cf ? `Loser counterfactual: ${cf.verdict}.` : 'Either bot could have taken it with the cheapest legal bid.'}`;
}
