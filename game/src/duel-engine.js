// duel-engine.js — the deterministic sealed-bid duel engine.
// Rules (exactly as briefed):
//   * A duel is 30 delivery orders: 1..5 capacity units, ceiling 8..28.
//   * Each bot starts each playing with 24 capacity. Cost = 3 per unit.
//   * Both bots bid hidden integers (or pass). A bid is valid only if
//     cost < bid <= ceiling and the bot has enough capacity left.
//   * Lowest valid bid wins; equal bids go to the fixed seat priority:
//     SEAT A. The winner spends the units and earns bid - cost.
//   * No valid bid: the order goes to nobody.
//   * The same 30-order sequence is played twice with seats swapped.
//     Higher total profit wins the duel; equal totals are a draw.
// Same seed + same two bots => byte-identical log, always. The log hash
// shown on Arena/Replay is FNV-1a over the canonical JSON of the log.

import { COST_PER_UNIT, ORDER_COUNT, START_CAPACITY, botById, orderCost } from './bots.js';

export const SEAT_PRIORITY = 'A'; // fixed tie-break, shown in the UI

// mulberry32: tiny seeded PRNG, identical in every browser and in Node.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrders(seed) {
  const rand = mulberry32(seed);
  const orders = [];
  for (let i = 0; i < ORDER_COUNT; i++) {
    orders.push({
      id: i + 1,
      units: 1 + Math.floor(rand() * 5),        // 1..5 capacity units
      ceiling: 8 + Math.floor(rand() * 21),     // 8..28 points
    });
  }
  return orders;
}

export function isValidBid(bid, order, capacityLeft) {
  return Number.isInteger(bid)
    && bid > orderCost(order)
    && bid <= order.ceiling
    && capacityLeft >= order.units;
}

// Play one pass over the order sequence. seatABot/seatBBot are bot objects.
export function runPlaying(orders, seatABot, seatBBot, playing, seed) {
  const capacity = { A: START_CAPACITY, B: START_CAPACITY };
  const profit = { A: 0, B: 0 };
  const entries = [];
  orders.forEach((order, index) => {
    const stateFor = (seat) => ({
      capacityLeft: capacity[seat],
      ordersLeft: ORDER_COUNT - index,
      seat, playing, seed,
    });
    const rawA = seatABot.bid(order, stateFor('A'));
    const rawB = seatBBot.bid(order, stateFor('B'));
    const bidA = isValidBid(rawA, order, capacity.A) ? rawA : null;
    const bidB = isValidBid(rawB, order, capacity.B) ? rawB : null;
    let winnerSeat = null;
    let reason = 'no valid bid — order unfilled';
    if (bidA !== null && bidB !== null) {
      if (bidA < bidB) { winnerSeat = 'A'; reason = 'lowest valid bid'; }
      else if (bidB < bidA) { winnerSeat = 'B'; reason = 'lowest valid bid'; }
      else { winnerSeat = SEAT_PRIORITY; reason = `tie ${bidA} = ${bidB} — Seat ${SEAT_PRIORITY} priority`; }
    } else if (bidA !== null) { winnerSeat = 'A'; reason = 'only valid bid'; }
    else if (bidB !== null) { winnerSeat = 'B'; reason = 'only valid bid'; }
    let earned = 0;
    if (winnerSeat) {
      const winningBid = winnerSeat === 'A' ? bidA : bidB;
      earned = winningBid - orderCost(order); // winner earns bid - cost
      capacity[winnerSeat] -= order.units;
      profit[winnerSeat] += earned;
    }
    entries.push({
      playing, orderId: order.id, units: order.units, ceiling: order.ceiling,
      cost: orderCost(order), bidA, bidB, winnerSeat, profit: earned, reason,
      capacityA: capacity.A, capacityB: capacity.B,
      scoreA: profit.A, scoreB: profit.B,
    });
  });
  return { entries, profit, capacity };
}

// A full duel: same orders twice, seats swapped, capacity reset per playing.
export function runDuel(botAId, botBId, seed) {
  const botA = botById(botAId);
  const botB = botById(botBId);
  const orders = generateOrders(seed);
  const first = runPlaying(orders, botA, botB, 1, seed);   // A in Seat A
  const second = runPlaying(orders, botB, botA, 2, seed);  // seats swapped
  const totalA = first.profit.A + second.profit.B;
  const totalB = first.profit.B + second.profit.A;
  const log = [...first.entries, ...second.entries];
  const duel = {
    seed, botA: botA.id, botB: botB.id, orders, log,
    totals: { [botA.id]: totalA, [botB.id]: totalB },
    winnerId: totalA === totalB ? null : (totalA > totalB ? botA.id : botB.id),
  };
  duel.hash = hashDuelLog(duel);
  return duel;
}

// Canonical JSON: fixed key order, so the hash is stable across engines.
export function canonicalLogJson(duel) {
  return JSON.stringify({
    seed: duel.seed, botA: duel.botA, botB: duel.botB,
    log: duel.log.map((e) => [
      e.playing, e.orderId, e.units, e.ceiling, e.bidA, e.bidB,
      e.winnerSeat, e.profit, e.capacityA, e.capacityB,
    ]),
  });
}

export function hashDuelLog(duel) {
  const text = canonicalLogJson(duel);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    h1 ^= text.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
    h2 = Math.imul(h2 ^ text.charCodeAt(i), 0x85ebca6b);
  }
  const hex = (h) => (h >>> 0).toString(16).padStart(8, '0');
  return `${hex(h1)}${hex(h2)}`.slice(0, 12);
}

export { COST_PER_UNIT };
