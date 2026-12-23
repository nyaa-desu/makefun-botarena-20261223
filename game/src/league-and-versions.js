// league-and-versions.js — round-robin leaderboard and version comparison,
// both driven by the same runDuel engine as the Arena (no hard-coded results).

import { BOTS, BOT_VERSIONS } from './bots.js';
import { runDuel } from './duel-engine.js';

export const LEAGUE_SEED = 20261223;

// Round-robin: every pair meets once; each duel itself plays the order
// sequence twice with seats swapped, so both seat orders are covered.
// League points: 3 per win, 1 per draw, 0 per loss.
export function runRoundRobinLeague(seed = LEAGUE_SEED) {
  const table = new Map(BOTS.map((b) => [b.id, {
    bot: b, played: 0, wins: 0, draws: 0, losses: 0,
    points: 0, totalScore: 0, duels: [],
  }]));
  const fixtures = [];
  let pairIndex = 0;
  for (let i = 0; i < BOTS.length; i++) {
    for (let j = i + 1; j < BOTS.length; j++) {
      const a = BOTS[i];
      const b = BOTS[j];
      const duel = runDuel(a.id, b.id, seed + pairIndex * 101);
      pairIndex++;
      fixtures.push(duel);
      const rowA = table.get(a.id);
      const rowB = table.get(b.id);
      rowA.played++; rowB.played++;
      rowA.totalScore += duel.totals[a.id];
      rowB.totalScore += duel.totals[b.id];
      rowA.duels.push(duel); rowB.duels.push(duel);
      if (duel.winnerId === null) {
        rowA.draws++; rowB.draws++; rowA.points += 1; rowB.points += 1;
      } else if (duel.winnerId === a.id) {
        rowA.wins++; rowB.losses++; rowA.points += 3;
      } else {
        rowB.wins++; rowA.losses++; rowB.points += 3;
      }
    }
  }
  const rows = [...table.values()]
    .map((r) => ({ ...r, averageScore: r.totalScore / Math.max(1, r.played) }))
    .sort((x, y) => y.points - x.points || y.averageScore - x.averageScore);
  return { rows, fixtures, seed };
}

// Version comparison: Taktik v1 and v2 face the SAME three opponents on the
// SAME seeds. Every order whose winner or profit changed is listed, so a
// developer sees exactly what the upgrade bought (or cost).
export const VERSION_OPPONENTS = ['sprint', 'marge', 'sniper'];
export const VERSION_SEEDS = [20261223, 777001, 424242];

export function compareBotVersions() {
  const matches = VERSION_OPPONENTS.map((opponentId, k) => {
    const seed = VERSION_SEEDS[k];
    const v1Duel = runDuel(BOT_VERSIONS.v1.id, opponentId, seed);
    const v2Duel = runDuel(BOT_VERSIONS.v2.id, opponentId, seed);
    const changedOrders = [];
    v1Duel.log.forEach((before, idx) => {
      const after = v2Duel.log[idx];
      // Normalize: the version bot itself is "taktik" in both duels, so a
      // row only counts as changed when the outcome really differs.
      const normalize = (id) => (id === BOT_VERSIONS.v1.id || id === BOT_VERSIONS.v2.id ? 'taktik' : id);
      const winnerBefore = normalize(winnerBotId(v1Duel, before));
      const winnerAfter = normalize(winnerBotId(v2Duel, after));
      if (winnerBefore !== winnerAfter || before.profit !== after.profit) {
        changedOrders.push({
          playing: before.playing, orderId: before.orderId,
          units: before.units, ceiling: before.ceiling,
          before: { winnerId: winnerBefore, profit: before.profit, bid: taktikBidOf(v1Duel, before) },
          after: { winnerId: winnerAfter, profit: after.profit, bid: taktikBidOf(v2Duel, after) },
        });
      }
    });
    return {
      opponentId, seed, v1Duel, v2Duel, changedOrders,
      v1Score: v1Duel.totals[BOT_VERSIONS.v1.id],
      v2Score: v2Duel.totals[BOT_VERSIONS.v2.id],
      opponentScoreV1: v1Duel.totals[opponentId],
      opponentScoreV2: v2Duel.totals[opponentId],
    };
  });
  const v1Total = matches.reduce((s, m) => s + m.v1Score, 0);
  const v2Total = matches.reduce((s, m) => s + m.v2Score, 0);
  return { matches, v1Total, v2Total, delta: v2Total - v1Total };
}

function seatBotId(duel, entry, seat) {
  // Playing 1: botA sits in Seat A. Playing 2: seats swapped.
  if (entry.playing === 1) return seat === 'A' ? duel.botA : duel.botB;
  return seat === 'A' ? duel.botB : duel.botA;
}

function winnerBotId(duel, entry) {
  return entry.winnerSeat ? seatBotId(duel, entry, entry.winnerSeat) : null;
}

function taktikBidOf(duel, entry) {
  return seatBotId(duel, entry, 'A') === duel.botA ? entry.bidA : entry.bidB;
}
