// Bot developer interface: a bot is one pure function. It receives only the
// visible state of the current order and returns an integer bid or "pass".
// Same visible state in, same bid out — that is what makes a duel replayable.
export function bidForOrder(bot, visibleState, params) {
  return bot.decide(visibleState, params ?? bot.params ?? {});
}

// The visible state every bot sees (nothing hidden, no opponent bid):
// { seed, leg, orderIndex, ordersLeft, order:{size,ceiling}, costPerUnit,
//   capacity, opponentCapacity, score, opponentScore, seat, prioritySeat,
//   history: [{winningBid, winnerSeat, size, ceiling}] }
export function visibleStateFor({ seed, leg, orderIndex, order, capacity, opponentCapacity, score, opponentScore, seat, history }) {
  return {
    seed, leg, orderIndex, ordersLeft: 30 - orderIndex, order,
    costPerUnit: 3, capacity, opponentCapacity, score, opponentScore,
    seat, prioritySeat: 'A', history,
  };
}

// A bid is only legal inside (cost, ceiling] with enough capacity left.
// Every rejection carries a named reason so the arena can show WHY, not just no.
export function validateBid(bid, order, capacity) {
  const cost = 3 * order.size;
  if (bid === 'pass' || bid === null || bid === undefined)
    return { valid: false, reason: 'pass', label: 'PASS — sat out' };
  if (!Number.isInteger(bid))
    return { valid: false, reason: 'not-integer', label: 'INVALID — bid is not an integer' };
  if (bid <= cost)
    return { valid: false, reason: 'at-or-below-cost', label: `INVALID — bid ${bid} ≤ cost ${cost}` };
  if (bid > order.ceiling)
    return { valid: false, reason: 'above-ceiling', label: `INVALID — bid ${bid} > ceiling ${order.ceiling}` };
  if (capacity < order.size)
    return { valid: false, reason: 'capacity', label: `INVALID — needs ${order.size} capacity, only ${capacity} left` };
  return { valid: true, reason: 'valid', label: `VALID — margin ${bid - cost} over cost ${cost}` };
}

// Clamp a bot's wished margin into a legal bid, or pass when no legal bid exists.
export function legalBid(wishedBid, order, capacity) {
  const cost = 3 * order.size;
  if (capacity < order.size || order.ceiling <= cost) return 'pass';
  return Math.max(cost + 1, Math.min(order.ceiling, Math.round(wishedBid)));
}
