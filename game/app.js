// BotArena Counterfactual UI: five screens, every number from the real engine.
// Arena (live duel + counterfactual) · Replay (seed + hash) · 12-seed League ·
// Version compare (what-if slider) · Developer (bot interface, JSON/CSV, import).
import { runDuel, explainOrder } from './duel-engine-counterfactual.js';
import { BOT_ROSTER, botById } from './bot-roster-learning-ev.js';
import { runMultiSeedLeague } from './leaderboard-multiseed.js';
import { compareBotVersions } from './version-compare-whatif.js';
import { exportDuelLog, exportDuelCsv, importDuelLog } from './duel-log-export-import.js';

const q = new URLSearchParams(location.search);
const state = {
  screen: q.get('shot') ?? 'arena',
  seed: q.get('seed') ?? 'arena-7',
  botX: q.get('x') ?? 'learner', botY: q.get('y') ?? 'expected-value',
  step: 0, playing: false, timer: null, aggressionY: 1.6, importMsg: '',
};
let log = runDuel(state.seed, botById(state.botX), botById(state.botY));
const flat = () => log.legs.flatMap((l) => l.records);
if (q.get('shot')) { // screenshot states: a mid-duel order where both bids are valid
  const i = flat().findIndex((r, idx) => idx >= 9 && r.a.valid && r.b.valid && r.a.bid !== r.b.bid);
  state.step = i >= 0 ? i : 12;
}
const el = document.getElementById('screen');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const chip = (side) => `<span class="chip ${side.valid ? 'ok' : side.reason === 'pass' ? 'pass' : 'bad'}">${esc(side.label)}</span>`;

function botCard(record, seat) {
  const side = seat === 'A' ? record.a : record.b;
  const bot = botById(side.botId);
  const won = record.winnerSeat === seat;
  return `<div class="bot ${won ? 'winner' : 'loser'}">
    <div class="seat">SEAT ${seat}${seat === 'A' ? ' · TIE PRIORITY' : ''}</div>
    <div class="botname">${esc(bot.name)}</div><div class="tag">${esc(bot.tag)}</div>
    <div class="bidlabel">SEALED BID</div>
    <div class="bid reveal">${side.bid === 'pass' ? 'PASS' : side.bid}</div>
    ${chip(side)}
    <div class="capbar"><div class="capfill" style="width:${side.capacityAfter / 24 * 100}%"></div></div>
    <div class="captext">capacity ${side.capacityBefore} → ${side.capacityAfter} / 24</div>
    <div class="scoretext">score ${record.scoreAfter[seat]}${won ? ` (+${record.earned})` : ''}</div></div>`;
}
function duelView(record, { replay = false } = {}) {
  const loserSeat = record.winnerSeat === 'A' ? 'B' : 'A';
  const cf = record.counterfactual[loserSeat];
  const loser = botById((loserSeat === 'A' ? record.a : record.b).botId);
  const winnerName = record.winnerSeat ? botById((record.winnerSeat === 'A' ? record.a : record.b).botId).name : null;
  return `<div class="duel">${botCard(record, 'A')}
    <div class="order"><div class="sub">LEG ${record.leg} · ORDER ${record.n} / 30</div>
      <div class="big">${record.order.size} unit${record.order.size === 1 ? '' : 's'}</div>
      <div class="sub">ceiling ${record.order.ceiling} · cost ${record.cost}</div>
      <div class="sub">valid: ${record.cost + 1}–${record.order.ceiling}</div></div>
    ${botCard(record, 'B')}</div>
  <div class="winnerbanner ${record.winnerSeat ? '' : 'nobody'}">${record.winnerSeat
    ? `🏆 ${esc(winnerName)} wins order ${record.n} — earns ${record.earned}`
    : `Nobody wins order ${record.n} — no valid bid`}</div>
  <div class="counter"><h2>COUNTERFACTUAL — WHY ${esc(loser.name.toUpperCase())} ${record.winnerSeat ? 'LOST' : 'DID NOT TAKE IT'}</h2>
    <div class="line">winning bid <b>${cf.winningBid ?? 'none'}</b> · ${esc(loser.name)} bid <b>${cf.myBid}</b>${cf.margin !== null ? ` · lost by <b>${cf.margin}</b>` : ''}
    · ${cf.maxWinningBid !== null ? `any bid <b>≤ ${cf.maxWinningBid}</b> would have won` : `<b>no legal bid could win</b> — ${esc(cf.impossible)}`}</div></div>
  ${replay ? `<div class="sub" style="margin-top:12px">${esc(explainOrder(record))}</div>` : ''}`;
}
function controls(showHash = true) {
  const opts = (sel) => BOT_ROSTER.map((b) => `<option value="${b.id}" ${b.id === sel ? 'selected' : ''}>${b.name}</option>`).join('');
  return `<div class="controls">
    <label>Bot X <select id="botX">${opts(state.botX)}</select></label>
    <label>Bot Y <select id="botY">${opts(state.botY)}</select></label>
    <label>Seed <input id="seed" value="${esc(state.seed)}" size="10"></label>
    <button id="back">◀ Step</button><button id="play">${state.playing ? '⏸ Pause' : '▶ Play'}</button><button id="fwd">Step ▶</button>
    <span>order ${state.step + 1} / 60 (leg ${state.step < 30 ? 1 : 2})</span></div>
  ${showHash ? `<div class="seedhash">seed <span>${esc(log.seed)}</span> · log hash <span>#${log.hash}</span></div>` : ''}`;
}
function bindControls() {
  const rerun = () => { log = runDuel(state.seed, botById(state.botX), botById(state.botY)); state.step = 0; render(); };
  document.getElementById('botX').onchange = (e) => { state.botX = e.target.value; rerun(); };
  document.getElementById('botY').onchange = (e) => { state.botY = e.target.value; rerun(); };
  document.getElementById('seed').onchange = (e) => { state.seed = e.target.value || 'arena-7'; rerun(); };
  document.getElementById('back').onclick = () => { state.step = Math.max(0, state.step - 1); render(); };
  document.getElementById('fwd').onclick = () => { state.step = Math.min(59, state.step + 1); render(); };
  document.getElementById('play').onclick = () => {
    state.playing = !state.playing;
    clearInterval(state.timer);
    if (state.playing) state.timer = setInterval(() => {
      if (state.step >= 59) { state.playing = false; clearInterval(state.timer); }
      else state.step++;
      render();
    }, 900);
    render();
  };
}
function renderArena() {
  el.innerHTML = duelView(flat()[state.step]) + controls();
  bindControls();
}
function renderReplay() {
  const record = flat()[state.step];
  const cells = flat().map((r, i) =>
    `<div class="cell ${r.winnerSeat === 'A' ? 'a' : r.winnerSeat === 'B' ? 'b' : 'none'} ${i === state.step ? 'sel' : ''}" data-i="${i}">${r.n}</div>`).join('');
  el.innerHTML = `<h1 class="screen-title">REPLAY — same seed, same log</h1>
    <div class="seedhash" style="font-size:54px">seed <span>${esc(log.seed)}</span> · hash <span>#${log.hash}</span></div>
    <div class="sub">${esc(botById(state.botX).name)} ${log.totals[state.botX]} — ${log.totals[state.botY]} ${esc(botById(state.botY).name)}${log.draw ? ' · DRAW' : ''} · leg 2 = same 30 orders, seats swapped, capacity reset to 24</div>
    <div class="strip">${cells}</div><div class="compact">` + duelView(record, { replay: true }) + `</div>` + controls(false);
  el.querySelectorAll('.cell').forEach((c) => c.onclick = () => { state.step = Number(c.dataset.i); render(); });
  bindControls();
}
const leagueCache = new Map(); // 180 duels per seed: compute once, reuse
function renderLeague() {
  if (!leagueCache.has(state.seed)) leagueCache.set(state.seed, runMultiSeedLeague(BOT_ROSTER, state.seed, 12));
  const league = leagueCache.get(state.seed);
  el.innerHTML = `<h1 class="screen-title">12-SEED LEAGUE</h1>
    <div class="sub">${league.totalDuels} duels · every pair, 12 seeds, both seat orders · win 3 pts, <b style="color:#ffd23f">draw 1 pt (${league.draws} draws)</b></div>
    <table><tr><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>Points</th><th>Avg score</th></tr>
    ${league.rows.map((r, i) => `<tr class="${i === 0 ? 'top' : ''}"><td>${i + 1}. ${esc(r.name)}</td><td>${r.played}</td><td>${r.won}</td><td class="drawcell">${r.drawn}</td><td>${r.lost}</td><td>${r.points}</td><td>${r.avgScore.toFixed(1)}</td></tr>`).join('')}
    </table><div class="sub" style="margin-top:12px">Points decide the league; avg score is shown so a high-scoring loser is visible, not hidden.</div>`;
}
function renderCompare() {
  const bot = botById('adaptive-capacity');
  const opponents = BOT_ROSTER.filter((b) => b.id !== bot.id).slice(0, 3);
  const cmp = compareBotVersions(bot, opponents, state.seed, { aggressionY: state.aggressionY });
  const verified = importDuelLog(exportDuelLog(log), botById);
  el.innerHTML = `<h1 class="screen-title">WHAT-IF: ${esc(bot.name)} vX vs vY</h1>
    <div class="sub">same 3 opponents (${opponents.map((o) => o.name).join(', ')}), same 4 seeds each · drag aggression, every flipped order is listed</div>
    <div class="controls"><label>aggression Y <b id="aggVal">${state.aggressionY.toFixed(2)}×</b></label>
      <input type="range" id="agg" min="0.5" max="2" step="0.05" value="${state.aggressionY}"></div>
    <div class="versus">
      <div class="vcard"><div class="lab">VERSION X · 1.00×</div><div class="num">${cmp.totalX}</div></div>
      <div class="vcard"><div class="lab">DELTA Y − X</div><div class="num delta ${cmp.delta < 0 ? 'neg' : ''}">${cmp.delta > 0 ? '+' : ''}${cmp.delta}</div></div>
      <div class="vcard"><div class="lab">VERSION Y · ${state.aggressionY.toFixed(2)}×</div><div class="num">${cmp.totalY}</div></div>
    </div>
    <div class="changed">${cmp.perOpponent.map((p) => `vs ${esc(p.opponent)}: ${p.scoreX} → ${p.scoreY} (<b>${p.delta > 0 ? '+' : ''}${p.delta}</b>)`).join(' · ')}<br>
    ${cmp.changedOrders.length} orders changed bid/outcome. Biggest flips: ${cmp.changedOrders.slice(0, 4).map((c) =>
      `leg${c.leg} #${c.order} vs ${esc(c.opponent)} bid ${c.bidX}→${c.bidY}, earned ${c.earnedX}→${c.earnedY} (<b>${c.delta > 0 ? '+' : ''}${c.delta}</b>)`).join(' · ')}</div>
    <div class="devstrip">DEVELOPER: <span>bidForOrder(state) → bid | "pass"</span> · exportDuelLog JSON · exportDuelCsv · importDuelLog <span>✓ hash verified #${verified.rerunHash}</span></div>`;
  document.getElementById('agg').oninput = (e) => { state.aggressionY = Number(e.target.value); render(); };
}
function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  a.download = name; a.click(); URL.revokeObjectURL(a.href);
}
function renderDeveloper() {
  el.innerHTML = `<h1 class="screen-title">DEVELOPER — write a bot in one function</h1>
  <pre>// bot-interface.js — visible state in, integer bid or "pass" out. Nothing hidden.
export function bidForOrder(bot, visibleState) { return bot.decide(visibleState); }
// visibleState: { order:{size,ceiling}, capacity, opponentCapacity, ordersLeft,
//   score, opponentScore, seat, history:[{winningBid,winnerSeat}] }
// Legal bid: 3*size &lt; bid ≤ ceiling, capacity ≥ size. Seat A wins ties.</pre>
  <div class="controls">
    <button id="dlJson">⬇ Export duel log (JSON)</button>
    <button id="dlCsv">⬇ Export duel log (CSV)</button>
    <button id="doImport">Import + verify hash</button>
    <span>${esc(state.importMsg)}</span></div>
  <textarea id="importBox" placeholder="Paste an exported botarena-duel-log/v1 JSON here — import re-runs seed+bots and verifies the hash before replaying."></textarea>
  <div class="seedhash">seed <span>${esc(log.seed)}</span> · hash <span>#${log.hash}</span></div>`;
  document.getElementById('dlJson').onclick = () => download(`botarena-${log.seed}.json`, exportDuelLog(log));
  document.getElementById('dlCsv').onclick = () => download(`botarena-${log.seed}.csv`, exportDuelCsv(log));
  document.getElementById('doImport').onclick = () => {
    try {
      const r = importDuelLog(document.getElementById('importBox').value, botById);
      state.importMsg = r.hashMatches ? `✓ hash verified #${r.rerunHash} — replay loaded` : '✗ HASH MISMATCH — file does not reproduce';
      if (r.hashMatches) { log = r.log; state.seed = log.seed; [state.botX, state.botY] = log.bots; state.step = 0; }
    } catch (err) { state.importMsg = `✗ import failed: ${err.message}`; }
    render();
  };
}
function render() {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.screen === state.screen));
  ({ arena: renderArena, replay: renderReplay, league: renderLeague, compare: renderCompare, developer: renderDeveloper })[state.screen]();
}
document.querySelectorAll('#tabs button').forEach((b) => b.onclick = () => { state.screen = b.dataset.screen; render(); });
render();
