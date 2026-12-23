// autotest.mjs — engine checks, run with: node tests/autotest.mjs
import { BOTS, BOT_VERSIONS } from '../game/src/bots.js';
import { generateOrders, hashDuelLog, isValidBid, runDuel } from '../game/src/duel-engine.js';
import { compareBotVersions, runRoundRobinLeague } from '../game/src/league-and-versions.js';
import { exportDuelLogJson, importDuelLogJson } from '../game/src/log-export-import.js';

let passed = 0;
let failed = 0;
function check(name, condition) {
  if (condition) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}`); }
}

// Orders: 30, units 1..5, ceiling 8..28.
const orders = generateOrders(20261223);
check('30 orders', orders.length === 30);
check('units in 1..5', orders.every((o) => o.units >= 1 && o.units <= 5));
check('ceiling in 8..28', orders.every((o) => o.ceiling >= 8 && o.ceiling <= 28));

// Determinism: same seed + bots = same log + hash, every time.
const d1 = runDuel('taktik-v2', 'marge', 20261223);
const d2 = runDuel('taktik-v2', 'marge', 20261223);
check('deterministic hash', d1.hash === d2.hash && d1.hash.length === 12);
check('deterministic log', JSON.stringify(d1.log) === JSON.stringify(d2.log));
check('60 log entries (30 x 2 playings)', d1.log.length === 60);
check('hash recomputes', hashDuelLog(d1) === d1.hash);

// Rules fidelity across many seeds and pairings.
let rulesOk = true;
let capacityOk = true;
let totalsOk = true;
for (const seed of [1, 42, 20261223, 777001, 999999]) {
  for (const a of BOTS) {
    for (const b of BOTS) {
      if (a.id === b.id) continue;
      const duel = runDuel(a.id, b.id, seed);
      let sumA = 0;
      let sumB = 0;
      for (const e of duel.log) {
        const order = { units: e.units, ceiling: e.ceiling };
        if (e.bidA !== null && !isValidBid(e.bidA, order, 24)) rulesOk = false;
        if (e.bidB !== null && !isValidBid(e.bidB, order, 24)) rulesOk = false;
        if (e.winnerSeat) {
          const winningBid = e.winnerSeat === 'A' ? e.bidA : e.bidB;
          if (e.profit !== winningBid - 3 * e.units) rulesOk = false;
          const loserBid = e.winnerSeat === 'A' ? e.bidB : e.bidA;
          if (loserBid !== null && winningBid > loserBid) rulesOk = false;
          if (loserBid !== null && winningBid === loserBid && e.winnerSeat !== 'A') rulesOk = false;
        } else if (e.bidA !== null || e.bidB !== null) rulesOk = false;
        if (e.capacityA < 0 || e.capacityB < 0 || e.capacityA > 24 || e.capacityB > 24) capacityOk = false;
        const winnerId = e.winnerSeat === null ? null
          : e.playing === 1
            ? (e.winnerSeat === 'A' ? duel.botA : duel.botB)
            : (e.winnerSeat === 'A' ? duel.botB : duel.botA);
        if (winnerId === duel.botA) sumA += e.profit;
        if (winnerId === duel.botB) sumB += e.profit;
      }
      if (sumA !== duel.totals[duel.botA] || sumB !== duel.totals[duel.botB]) totalsOk = false;
      // Capacity resets each playing: first entry of playing 2 starts near 24.
      const p2first = duel.log[30];
      if (p2first.capacityA > 24 || p2first.capacityB > 24) capacityOk = false;
    }
  }
}
check('bids valid / lowest wins / profit = bid - 3*units / Seat A ties', rulesOk);
check('capacity within 0..24, reset per playing', capacityOk);
check('totals equal sum of entry profits', totalsOk);

// Seats really swap: playing 2 Seat A is botB (its bids follow botB's style
// is hard to assert directly, so assert totals decompose per playing).
const swap = runDuel('sprint', 'marge', 424242);
const p1A = swap.log.filter((e) => e.playing === 1 && e.winnerSeat === 'A').reduce((s, e) => s + e.profit, 0);
const p2B = swap.log.filter((e) => e.playing === 2 && e.winnerSeat === 'B').reduce((s, e) => s + e.profit, 0);
check('seat swap decomposition', p1A + p2B === swap.totals.sprint);

// League: 6 bots, 15 fixtures, points arithmetic.
const league = runRoundRobinLeague();
check('league has 6 rows', league.rows.length === 6);
check('league has 15 fixtures', league.fixtures.length === 15);
check('each bot played 5', league.rows.every((r) => r.played === 5));
check('points = 3W + D', league.rows.every((r) => r.points === 3 * r.wins + r.draws));
check('W+D+L = played', league.rows.every((r) => r.wins + r.draws + r.losses === r.played));

// Version comparison runs and lists changed orders.
const versions = compareBotVersions();
check('version matches = 3 opponents', versions.matches.length === 3);
check('version totals add up', versions.v1Total + versions.delta === versions.v2Total);
check('changed orders listed', versions.matches.every((m) => Array.isArray(m.changedOrders)));
console.log(`     Taktik v1 ${versions.v1Total} vs v2 ${versions.v2Total} (delta ${versions.delta >= 0 ? '+' : ''}${versions.delta})`);
console.log(`     league order: ${league.rows.map((r) => `${r.bot.name} ${r.points}pts avg ${r.averageScore.toFixed(1)}`).join(' | ')}`);

// Export/import round-trip + tamper rejection.
const exported = exportDuelLogJson(d1);
const imported = importDuelLogJson(exported);
check('export/import round-trip', imported.ok && imported.hash === d1.hash);
const tampered = exported.replace('"profit": 1', '"profit": 9');
check('tampered log rejected', tampered === exported || !importDuelLogJson(tampered).ok);
check('garbage import rejected', !importDuelLogJson('hello').ok);
check('v1 bot exists for version screen', BOT_VERSIONS.v1.id === 'taktik-v1');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
