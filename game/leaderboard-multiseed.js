// Multi-seed round-robin league: every pair duels over N seeds (each duel is
// already both seat orders), so one lucky seed cannot crown a bot. Draws are
// counted and shown explicitly (never folded into losses); points: win 3, draw 1.
import { runDuel } from './duel-engine-counterfactual.js';

export function runMultiSeedLeague(bots, baseSeed, seedCount = 12) {
  const table = new Map(bots.map((b) => [b.id, {
    botId: b.id, name: b.name, played: 0, won: 0, drawn: 0, lost: 0, points: 0, scoreFor: 0,
  }]));
  const duels = [];
  for (let i = 0; i < bots.length; i++) for (let j = i + 1; j < bots.length; j++) {
    for (let k = 0; k < seedCount; k++) {
      const log = runDuel(`${baseSeed}+${k}`, bots[i], bots[j]);
      duels.push(log);
      const x = table.get(bots[i].id), y = table.get(bots[j].id);
      x.played++; y.played++;
      x.scoreFor += log.totals[bots[i].id]; y.scoreFor += log.totals[bots[j].id];
      if (log.draw) { x.drawn++; y.drawn++; x.points++; y.points++; }
      else if (log.winnerId === bots[i].id) { x.won++; y.lost++; x.points += 3; }
      else { y.won++; x.lost++; y.points += 3; }
    }
  }
  const rows = [...table.values()]
    .map((r) => ({ ...r, avgScore: r.scoreFor / r.played }))
    .sort((a, b) => b.points - a.points || b.avgScore - a.avgScore);
  return { rows, duels, seedCount, totalDuels: duels.length, draws: duels.filter((d) => d.draw).length };
}
