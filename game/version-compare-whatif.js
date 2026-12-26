// Version comparison with a what-if knob: version X and version Y of one bot
// face the same 3 opponents on the same seeds. The report lists every order
// whose outcome flipped, with the score delta, so a tuning change is auditable
// order by order instead of a single unexplained total. Aggression multiplies
// the margin asked for, so the slider reads the way a tuner expects.
import { runDuel } from './duel-engine-counterfactual.js';

export function compareBotVersions(bot, opponents, baseSeed, { aggressionX = 1, aggressionY = 1.6, seedCount = 4 } = {}) {
  const perOpponent = [];
  const changedOrders = [];
  let totalX = 0, totalY = 0;
  for (const opp of opponents) {
    let x = 0, y = 0;
    for (let k = 0; k < seedCount; k++) {
      const seed = `${baseSeed}+${k}`;
      const logX = runDuel(seed, bot, opp, { [bot.id]: { aggression: aggressionX } });
      const logY = runDuel(seed, bot, opp, { [bot.id]: { aggression: aggressionY } });
      x += logX.totals[bot.id]; y += logY.totals[bot.id];
      for (let leg = 0; leg < 2; leg++) for (let n = 0; n < 30; n++) {
        const rx = logX.legs[leg].records[n], ry = logY.legs[leg].records[n];
        const mineX = leg === 0 ? rx.a : rx.b, mineY = leg === 0 ? ry.a : ry.b;
        const earnedX = rx.winnerSeat === (leg === 0 ? 'A' : 'B') ? rx.earned : 0;
        const earnedY = ry.winnerSeat === (leg === 0 ? 'A' : 'B') ? ry.earned : 0;
        if (mineX.bid !== mineY.bid || earnedX !== earnedY) {
          changedOrders.push({
            opponent: opp.name, seed, leg: leg + 1, order: n + 1,
            size: rx.order.size, ceiling: rx.order.ceiling,
            bidX: mineX.bid, bidY: mineY.bid, earnedX, earnedY, delta: earnedY - earnedX,
          });
        }
      }
    }
    perOpponent.push({ opponent: opp.name, scoreX: x, scoreY: y, delta: y - x });
    totalX += x; totalY += y;
  }
  changedOrders.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  return { botName: bot.name, aggressionX, aggressionY, seedCount, perOpponent, totalX, totalY, delta: totalY - totalX, changedOrders };
}
