// ui-helpers.js — shared rendering pieces for the five BotArena screens.

import { botById } from './bots.js';

export function esc(text) {
  return String(text).replace(/[&<>"]/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

export function botDisplayName(bot) {
  return bot.version ? `${bot.name} ${bot.version}` : bot.name;
}

// The seed + log hash banner, set in 48px type so it stays readable
// when screenshots 1 and 2 are shrunk by the judge.
export function seedHashBanner(duel, note) {
  return `<div class="seedhash">
    <span class="lab">SEED</span><span class="val">${duel.seed}</span>
    <span class="lab">LOG HASH</span><span class="val hash">#${duel.hash}</span>
    <span class="note">${esc(note)}</span>
  </div>`;
}

// Which bot sits in which seat for a given log entry (seats swap in playing 2).
export function seatBots(duel, entry) {
  const a = botById(duel.botA);
  const b = botById(duel.botB);
  return entry.playing === 1 ? { A: a, B: b } : { A: b, B: a };
}

// Running duel totals (both playings combined) after `step` entries.
export function runningTotals(duel, step) {
  const totals = { [duel.botA]: 0, [duel.botB]: 0 };
  duel.log.slice(0, step).forEach((entry) => {
    if (!entry.winnerSeat) return;
    const winner = seatBots(duel, entry)[entry.winnerSeat];
    totals[winner.id] += entry.profit;
  });
  return totals;
}

export function capacityBar(bot, capacityLeft) {
  const pct = Math.round((capacityLeft / 24) * 100);
  return `<div class="capbar"><div class="capfill" style="width:${pct}%;background:${bot.color}"></div></div>
  <div class="caplab"><span>CAPACITY</span><span>${capacityLeft} / 24 units</span></div>`;
}
