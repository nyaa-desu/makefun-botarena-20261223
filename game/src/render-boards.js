// render-boards.js — Screen 3 (Leaderboard), Screen 4 (Version comparison)
// and Screen 5 (Developer page: bot interface + JSON log export/import).

import { botById } from './bots.js';
import { botDisplayName, esc } from './ui-helpers.js';

export function renderLeaderboardScreen(league) {
  const maxPoints = Math.max(...league.rows.map((r) => r.points), 1);
  const rows = league.rows.map((r, i) => `<tr>
    <td class="rank">${i + 1}</td>
    <td style="color:${r.bot.color}">${esc(botDisplayName(r.bot))}
      <span class="bottag" style="background:${r.bot.color}">${r.bot.tag}</span></td>
    <td>${r.wins}W · ${r.draws}D · ${r.losses}L</td>
    <td><div class="ptsbar"><div class="ptsfill" style="width:${(r.points / maxPoints) * 100}%;background:${r.bot.color}"></div></div></td>
    <td style="font-size:34px">${r.points} pts</td>
    <td>avg ${r.averageScore.toFixed(1)}</td>
  </tr>`).join('');
  const champion = league.rows[0];
  return `
  <h1 class="screen">LEADERBOARD — round-robin league</h1>
  <div class="sub">6 bots · 15 pairings · every duel plays both seat orders (30 orders × 2) ·
    3 pts per win, 1 per draw · league seed ${league.seed}</div>
  <table class="board">
    <tr><th>#</th><th>BOT</th><th>RECORD</th><th>POINTS BAR</th><th>POINTS</th><th>AVG SCORE</th></tr>
    ${rows}
  </table>
  <div class="proof">
    <div class="p">🏆 Champion: ${esc(botDisplayName(champion.bot))} — ${champion.points} pts, avg ${champion.averageScore.toFixed(1)} / duel</div>
    <div class="p">Every fixture is a real seeded duel — replay any of them from its seed</div>
  </div>`;
}

export function renderVersionScreen(comparison) {
  const { matches, v1Total, v2Total, delta } = comparison;
  const matchRows = matches.map((m) => {
    const opp = botById(m.opponentId);
    const d = m.v2Score - m.v1Score;
    return `<tr>
      <td style="color:${opp.color}">vs ${esc(botDisplayName(opp))}</td>
      <td>seed ${m.seed}</td>
      <td>v1: <b>${m.v1Score}</b> <span style="color:var(--dim)">(opp ${m.opponentScoreV1})</span></td>
      <td>v2: <b>${m.v2Score}</b> <span style="color:var(--dim)">(opp ${m.opponentScoreV2})</span></td>
      <td class="${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '+' : ''}${d}</td>
      <td>${m.changedOrders.length} orders changed</td>
    </tr>`;
  }).join('');
  const changed = matches.flatMap((m) => m.changedOrders.map((c) => ({ ...c, opponentId: m.opponentId })));
  const shown = changed.slice(0, 3);
  const changedRows = shown.map((c) => {
    const name = (id) => (!id ? 'nobody' : id === 'taktik' ? 'Taktik' : esc(botDisplayName(botById(id))));
    return `<tr>
      <td>vs ${esc(botDisplayName(botById(c.opponentId)))}</td>
      <td>P${c.playing} #${c.orderId} · ${c.units}u ceil ${c.ceiling}</td>
      <td>v1 bid ${c.before.bid === null ? 'pass' : c.before.bid} → ${name(c.before.winnerId)} +${c.before.profit}</td>
      <td>v2 bid ${c.after.bid === null ? 'pass' : c.after.bid} → ${name(c.after.winnerId)} +${c.after.profit}</td>
    </tr>`;
  }).join('');
  return `
  <h1 class="screen">VERSION — Taktik v1 vs v2</h1>
  <div class="sub">Same 3 opponents, same seeds, same orders — only the bot changed. v2 prices profit density, skips thin orders.</div>
  <div class="hugenums">
    <div class="huge"><div class="l">TAKTIK v1 TOTAL</div><div class="v">${v1Total}</div></div>
    <div class="huge" style="border-color:var(--teal)"><div class="l">TAKTIK v2 TOTAL</div>
      <div class="v" style="color:var(--teal)">${v2Total}</div></div>
    <div class="huge"><div class="l">UPGRADE DELTA</div>
      <div class="v ${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '+' : ''}${delta}</div></div>
  </div>
  <table class="board" style="margin-top:10px">
    <tr><th>OPPONENT</th><th>SEED</th><th>v1 DUEL</th><th>v2 DUEL</th><th>DELTA</th><th>CHANGED</th></tr>
    ${matchRows}
  </table>
  <h2 style="font-size:24px;margin:12px 0 6px">Orders where the result changed (${changed.length} total, first ${shown.length})</h2>
  <table class="board changed">
    <tr><th>MATCH</th><th>ORDER</th><th>BEFORE (v1)</th><th>AFTER (v2)</th></tr>
    ${changedRows}
  </table>
  ${developerStrip()}`;
}

// Developer page teaser shown inside the version screenshot (the full
// developer screen is one tab away; screenshots are capped at four).
export function developerStrip() {
  return `<div class="devstrip">
    <span class="dt">DEVELOPER</span>
    <code>bid(order, state) → integer | null</code>
    <span class="dnote">Export / import duel-log JSON + hash-verify → Developer tab</span>
  </div>`;
}

export function renderDeveloperScreen(duel, exportedJson, importMessage) {
  return `
  <h1 class="screen">DEVELOPER — write your own bot</h1>
  <div class="sub">A bot is one deterministic function. The engine validates every bid,
    so your bot can only lose by bidding badly — never by breaking the rules.</div>
  <div class="grid2">
    <div class="panel">
      <h2>Bot interface</h2>
      <pre class="code">// order = { id, units, ceiling }   units 1..5, ceiling 8..28
// state = { capacityLeft, ordersLeft, seat, playing, seed }
// Return an integer bid, or null to pass.
// Valid only if 3*units &lt; bid &lt;= ceiling
// and capacityLeft &gt;= units. Lowest valid bid wins;
// ties go to Seat A. Winner earns bid - 3*units.
export const myBot = {
  id: 'my-bot', name: 'MyBot', tag: 'CUSTOM',
  bid(order, state) {
    const cost = 3 * order.units;
    const room = order.ceiling - cost;
    if (room &lt;= 1) return null;          // too thin
    if (state.capacityLeft &lt; order.units) return null;
    return cost + Math.max(1, Math.round(room * 0.3));
  },
};
// Deterministic only: no Date, no Math.random.
// Hash state.seed + order.id if you want "random" bids
// that still replay exactly (see Zufall-fix).</pre>
      <div style="font-weight:700;color:var(--dim)">Add it to BOTS in game/src/bots.js and it
        joins the Arena, the league and version comparisons automatically.</div>
    </div>
    <div class="panel">
      <h2>Duel log — JSON export / import</h2>
      <div style="font-weight:800;margin-bottom:8px">Current duel: seed ${duel.seed} ·
        ${esc(botDisplayName(botById(duel.botA)))} vs ${esc(botDisplayName(botById(duel.botB)))} ·
        hash #${duel.hash}</div>
      <textarea class="logbox" id="logBox" spellcheck="false">${esc(exportedJson)}</textarea>
      <div class="controls">
        <button class="primary" data-action="export">⬇ Export JSON</button>
        <button data-action="copy">Copy</button>
        <button data-action="import">Import + verify hash</button>
      </div>
      <div style="font-weight:900;font-size:18px;margin-top:10px">${esc(importMessage || '')}</div>
      <div style="font-weight:700;color:var(--dim);margin-top:6px">
        Import re-runs the duel from seed + bots and rejects the file unless the
        reproduced hash matches — a tampered or foreign log cannot sneak in.</div>
    </div>
  </div>`;
}
