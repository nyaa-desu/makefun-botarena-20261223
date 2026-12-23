// bots.js — the BotArena bot interface and the six built-in deterministic bots.
//
// BOT INTERFACE (developer contract):
//   A bot is an object { id, name, tag, color, strategy, bid(order, state) }.
//   order = { id, units, ceiling }          // units 1..5, ceiling 8..28 points
//   state = { capacityLeft, ordersLeft, seat, playing, seed }
//   bid() returns an integer bid, or null to pass.
//   A bid is valid only if:  cost < bid <= ceiling,  cost = 3 * units,
//   and capacityLeft >= units. The engine rejects anything else as a pass,
//   so a bot can never break the rules — it can only lose by bidding badly.
//   Bots must be deterministic: same order + same state = same bid, always.
//   No Date, no Math.random. Zufall-fix shows how to be "random" legally:
//   it hashes the seed and the order id, so its bids replay exactly.

export const COST_PER_UNIT = 3;
export const START_CAPACITY = 24;
export const ORDER_COUNT = 30;

export function orderCost(order) {
  return COST_PER_UNIT * order.units;
}

// Clamp a bot's wished-for bid into the legal window, or pass (null)
// when no legal bid exists at all (ceiling at/below cost, or no capacity).
export function legalBid(wished, order, state) {
  const cost = orderCost(order);
  if (state.capacityLeft < order.units) return null;
  if (order.ceiling <= cost) return null;
  const bid = Math.round(wished);
  if (bid <= cost) return cost + 1;
  if (bid > order.ceiling) return order.ceiling;
  return bid;
}

// Deterministic 0..1 value from a string key (FNV-1a). Used by Zufall-fix.
export function seededUnit(key) {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return ((h >>> 0) % 10000) / 10000;
}

function headroom(order) {
  return order.ceiling - orderCost(order);
}

// ---- The six built-in bots -------------------------------------------------
// Every strategy below is a pure function of (order, state): replay-safe.

const sprint = {
  id: 'sprint', name: 'Sprint', tag: 'VOLUME', color: '#ffb02e',
  strategy: 'Bids cost+1 (cost+2 on rich orders) to win almost everything early.',
  bid(order, state) {
    const bonus = headroom(order) >= 10 ? 2 : 1;
    return legalBid(orderCost(order) + bonus, order, state);
  },
};

const marge = {
  id: 'marge', name: 'Marge', tag: 'MARGIN', color: '#ff5d8f',
  strategy: 'Asks for 65% of the headroom; wins less, earns more per win.',
  bid(order, state) {
    return legalBid(orderCost(order) + Math.max(1, Math.round(headroom(order) * 0.65)), order, state);
  },
};

const ledger = {
  id: 'ledger', name: 'Ledger', tag: 'STEADY', color: '#4cc9f0',
  strategy: 'Steady 35% of headroom, never below cost+2; passes on thin orders.',
  bid(order, state) {
    if (headroom(order) < 3) return null;
    return legalBid(orderCost(order) + Math.max(2, Math.round(headroom(order) * 0.35)), order, state);
  },
};

const sniper = {
  id: 'sniper', name: 'Sniper', tag: 'VALUE', color: '#b8f135',
  strategy: 'Only hunts rich orders (ceiling per unit >= 5), then bids cost+2.',
  bid(order, state) {
    if (order.ceiling / order.units < 5) return null;
    return legalBid(orderCost(order) + 2, order, state);
  },
};

const zufall = {
  id: 'zufall', name: 'Zufall-fix', tag: 'SEEDED', color: '#c77dff',
  strategy: 'Pseudo-random bid from hash(seed, order, seat) — wild, yet replays.',
  bid(order, state) {
    const r = seededUnit(`${state.seed}|${state.playing}|${order.id}|${state.seat}`);
    return legalBid(orderCost(order) + 1 + Math.floor(r * Math.max(1, headroom(order))), order, state);
  },
};

// Taktik exists in two versions so the Version screen can compare them on
// identical opponents and seeds. v2 is the "learned from replays" upgrade:
// it prices capacity scarcity and skips low-density orders when capacity
// is precious, instead of v1's flat scarcity surcharge.
function taktikBid(version) {
  return function bid(order, state) {
    const cost = orderCost(order);
    const room = headroom(order);
    if (room <= 0 || state.capacityLeft < order.units) return null;
    // Capacity pressure: how much capacity we hold vs. orders still to come.
    const pressure = state.capacityLeft / Math.max(1, state.ordersLeft);
    if (version === 1) {
      const share = pressure < 0.7 ? 0.55 : pressure < 1.2 ? 0.35 : 0.18;
      return legalBid(cost + Math.max(1, Math.round(room * share)), order, state);
    }
    // v2: profit density of this order vs. saving capacity for later orders.
    const density = room / order.units;
    if (pressure < 0.8 && density < 1.6 && state.ordersLeft > 4) return null;
    const share = pressure < 0.6 ? 0.62 : pressure < 1.0 ? 0.42 : pressure < 1.6 ? 0.26 : 0.14;
    const lateDiscount = state.ordersLeft <= 5 && state.capacityLeft >= order.units * 2 ? -1 : 0;
    return legalBid(cost + Math.max(1, Math.round(room * share) + lateDiscount), order, state);
  };
}

const taktikV1 = {
  id: 'taktik-v1', name: 'Taktik', tag: 'ADAPTIVE', color: '#2ee6a8', version: 'v1',
  strategy: 'v1: flat scarcity surcharge — dearer bids when capacity runs low.',
  bid: taktikBid(1),
};

const taktikV2 = {
  id: 'taktik-v2', name: 'Taktik', tag: 'ADAPTIVE', color: '#2ee6a8', version: 'v2',
  strategy: 'v2: prices profit density, skips thin orders, discounts late.',
  bid: taktikBid(2),
};

export const BOTS = [sprint, marge, taktikV2, zufall, ledger, sniper];
export const BOT_VERSIONS = { v1: taktikV1, v2: taktikV2 };
export const ALL_BOTS = [...BOTS, taktikV1];

export function botById(id) {
  return ALL_BOTS.find((b) => b.id === id) || BOTS[0];
}
