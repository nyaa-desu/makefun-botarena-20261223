// log-export-import.js — JSON export and import of a full duel log.
// Export: one JSON document with seed, bots, orders, every log entry,
// totals and the log hash. Import: parses, validates the schema, then
// RE-RUNS the duel from seed+bots and checks the hash — an imported log
// that does not reproduce is rejected, which is the determinism proof.

import { hashDuelLog, runDuel } from './duel-engine.js';

export const LOG_FORMAT = 'botarena-duel-log/v1';

export function exportDuelLogJson(duel) {
  return JSON.stringify({
    format: LOG_FORMAT,
    seed: duel.seed,
    botA: duel.botA,
    botB: duel.botB,
    seatPriority: 'A',
    orders: duel.orders,
    log: duel.log,
    totals: duel.totals,
    winnerId: duel.winnerId,
    hash: duel.hash,
  }, null, 2);
}

export function importDuelLogJson(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Not valid JSON.' };
  }
  if (!data || data.format !== LOG_FORMAT) {
    return { ok: false, error: `Expected format "${LOG_FORMAT}".` };
  }
  if (!Number.isInteger(data.seed) || !data.botA || !data.botB || !Array.isArray(data.log)) {
    return { ok: false, error: 'Missing seed, botA, botB or log array.' };
  }
  if (data.log.length !== 60) {
    return { ok: false, error: `Log must hold 60 entries (30 orders x 2 playings), got ${data.log.length}.` };
  }
  // Determinism check: replay from seed + bots and compare hashes.
  const replayed = runDuel(data.botA, data.botB, data.seed);
  const importedHash = hashDuelLog({ seed: data.seed, botA: data.botA, botB: data.botB, log: data.log });
  if (importedHash !== data.hash) {
    return { ok: false, error: `Hash mismatch: file says ${data.hash}, contents hash to ${importedHash}.` };
  }
  if (replayed.hash !== data.hash) {
    return { ok: false, error: `Replay mismatch: seed+bots reproduce ${replayed.hash}, not ${data.hash}.` };
  }
  return { ok: true, duel: replayed, hash: data.hash };
}
