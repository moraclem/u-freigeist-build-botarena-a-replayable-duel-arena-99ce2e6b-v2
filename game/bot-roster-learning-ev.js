// Six built-in deterministic bots. Each is a pure bidForOrder function over the
// visible state; params.aggression (0.5-2) multiplies the margin a bot asks
// for — the what-if knob. No bot ever sees the opponent's sealed bid.
import { legalBid } from './bot-interface.js';
import { seedToInt } from './duel-engine-counterfactual.js';

const headroom = (s) => s.order.ceiling - 3 * s.order.size;
const scarce = (s) => s.capacity / Math.max(1, s.ordersLeft); // capacity per order left

export const BOT_ROSTER = [
  {
    id: 'volume-low', name: 'VolumeLow', tag: 'wins volume at cost+1/+2',
    params: { aggression: 1 },
    decide(s, p) {
      if (headroom(s) < 1) return 'pass';
      return legalBid(3 * s.order.size + (s.order.size >= 4 ? 2 : 1) * p.aggression, s.order, s.capacity);
    },
  },
  {
    id: 'margin-max', name: 'MarginMax', tag: 'only fat margins, else pass',
    params: { aggression: 1 },
    decide(s, p) {
      const want = Math.floor(headroom(s) * 0.72 * p.aggression);
      if (want < 4) return 'pass';
      return legalBid(s.order.ceiling - Math.max(0, headroom(s) - want), s.order, s.capacity);
    },
  },
  {
    id: 'adaptive-capacity', name: 'AdaptiveCapacity', tag: 'prices capacity vs orders left',
    params: { aggression: 1 },
    decide(s, p) {
      if (headroom(s) < 1) return 'pass';
      const pressure = scarce(s); // >1: rich, bid low; <0.5: hoard for fat orders
      const margin = pressure > 1 ? 1 : pressure > 0.65 ? 3 : pressure > 0.4 ? 6 : 10;
      if (margin * p.aggression > headroom(s)) return 'pass';
      return legalBid(3 * s.order.size + margin * p.aggression, s.order, s.capacity);
    },
  },
  {
    id: 'expected-value', name: 'ExpectedValue', tag: 'bids where win-chance x margin peaks',
    params: { aggression: 1 },
    decide(s, p) {
      const cost = 3 * s.order.size;
      let best = 'pass', bestEv = 0.35; // pass unless expected margin clears the bar
      for (let bid = cost + 1; bid <= s.order.ceiling; bid++) {
        // Rival bids are modelled uniform over (cost, ceiling]; seat A ties win.
        const winChance = (s.order.ceiling - bid + (s.seat === 'A' ? 1 : 0)) / Math.max(1, s.order.ceiling - cost);
        const ev = winChance * (bid - cost) * p.aggression - s.order.size * 0.22; // capacity has a price
        if (ev > bestEv) { bestEv = ev; best = bid; }
      }
      return best === 'pass' ? 'pass' : legalBid(best, s.order, s.capacity);
    },
  },
  {
    id: 'learner', name: 'Learner', tag: 'undercuts the rival winning-bid median',
    params: { aggression: 1 },
    decide(s, p) {
      const cost = 3 * s.order.size;
      const rivalWins = s.history.filter((h) => h.winnerSeat && h.winnerSeat !== s.seat)
        .map((h) => h.winningBid - 3 * h.size).sort((x, y) => x - y);
      if (!rivalWins.length) return legalBid(cost + 3 * p.aggression, s.order, s.capacity);
      const medianMargin = rivalWins[Math.floor(rivalWins.length / 2)];
      const margin = Math.max(3, Math.round(medianMargin * p.aggression));
      if (s.capacity < 8 && margin < 5) return 'pass'; // late: only fat orders
      if (margin > headroom(s)) return 'pass';
      return legalBid(cost + margin, s.order, s.capacity);
    },
  },
  {
    id: 'seeded-dice', name: 'SeededDice', tag: 'seeded pseudo-random, still replayable',
    params: { aggression: 1 },
    decide(s, p) {
      if (headroom(s) < 1) return 'pass';
      const roll = seedToInt(`${s.seed}:${s.leg}:${s.orderIndex}:dice`) % 100;
      if (roll < 18) return 'pass';
      const span = Math.max(1, Math.floor(headroom(s) * 0.8));
      return legalBid(3 * s.order.size + (1 + (roll % span)) * p.aggression, s.order, s.capacity);
    },
  },
];
export const botById = (id) => BOT_ROSTER.find((b) => b.id === id) ?? BOT_ROSTER[0];
