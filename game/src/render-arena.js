// render-arena.js — Screen 1 (Arena live duel) and Screen 2 (Replay).
// Both are driven by the real engine log; `step` = entries revealed (1..60).

import { BOTS, botById } from './bots.js';
import { botDisplayName, capacityBar, esc, runningTotals, seatBots, seedHashBanner } from './ui-helpers.js';

function botCard(duel, entry, seat, totals) {
  const bot = seatBots(duel, entry)[seat];
  const bid = seat === 'A' ? entry.bidA : entry.bidB;
  const capacity = seat === 'A' ? entry.capacityA : entry.capacityB;
  const won = entry.winnerSeat === seat;
  return `<div class="botcard ${won ? 'winner' : ''}">
    <div class="seat">SEAT ${seat}${seat === 'A' ? ' · TIE PRIORITY' : ''}</div>
    <div class="botname" style="color:${bot.color}">${esc(botDisplayName(bot))}
      <span class="bottag" style="background:${bot.color}">${bot.tag}</span></div>
    <div class="botstrat">${esc(bot.strategy)}</div>
    <div class="bigscore">${totals[bot.id]}<small> pts total</small></div>
    ${capacityBar(bot, capacity)}
    <div class="bidbox ${won ? 'won' : ''}">
      <span class="blab">SEALED BID</span>
      <span class="bval">${bid === null ? 'PASS' : bid}</span>
      ${won ? `<span class="wonflag">WINS +${entry.profit}</span>` : ''}
    </div>
  </div>`;
}

function orderCard(entry) {
  const winnerText = entry.winnerSeat
    ? `Seat ${entry.winnerSeat} takes it · +${entry.profit} pts`
    : 'Nobody takes it';
  return `<div class="ordercard">
    <div class="playing">PLAYING ${entry.playing} OF 2 · ${entry.playing === 1 ? 'SEATS AS DRAWN' : 'SEATS SWAPPED'}</div>
    <div class="orderno">ORDER #${entry.orderId} / 30</div>
    <div class="ordernums">
      <div><div class="n">${entry.units}</div><div class="l">UNITS</div></div>
      <div><div class="n">${entry.ceiling}</div><div class="l">CEILING</div></div>
      <div><div class="n">${entry.cost}</div><div class="l">COST 3×${entry.units}</div></div>
    </div>
    <div class="verdict">${winnerText}</div>
    <div class="why">Why: ${esc(entry.reason)} · profit = bid − cost</div>
  </div>`;
}

function orderStrip(duel, step) {
  const row = (playing) => {
    const cells = duel.log
      .filter((e) => e.playing === playing)
      .map((e) => {
        const idx = (playing - 1) * 30 + e.orderId;
        const winner = e.winnerSeat ? seatBots(duel, e)[e.winnerSeat] : null;
        const cls = idx === step ? 'cur' : idx > step ? 'future' : '';
        const bg = winner && idx <= step ? `background:${winner.color};color:#0b0e1a;` : '';
        return `<div class="cell ${cls}" style="${bg}" title="Order ${e.orderId}">${e.orderId}</div>`;
      }).join('');
    return `<div class="srow"><div class="slab">PLAYING ${playing}</div>${cells}</div>`;
  };
  const a = botById(duel.botA);
  const b = botById(duel.botB);
  return `<div class="strip">${row(1)}${row(2)}
    <div class="srow"><div class="slab"></div>
      <span style="font-weight:800;color:${a.color}">■ ${esc(botDisplayName(a))} won</span>
      <span style="font-weight:800;color:${b.color};margin-left:18px">■ ${esc(botDisplayName(b))} won</span>
      <span style="font-weight:800;color:var(--dim);margin-left:18px">■ unfilled / not yet played</span>
    </div></div>`;
}

export function renderArenaScreen(duel, step, playing) {
  const entry = duel.log[step - 1];
  const totals = runningTotals(duel, step);
  const finished = step >= 60;
  const finalNote = finished
    ? (duel.winnerId
      ? `DUEL OVER — ${botDisplayName(botById(duel.winnerId))} wins ${duel.totals[duel.botA]} : ${duel.totals[duel.botB]}`
      : `DUEL OVER — draw ${duel.totals[duel.botA]} : ${duel.totals[duel.botB]}`)
    : `Playing ${entry.playing} · order ${entry.orderId} · bids revealed`;
  return `
  ${seedHashBanner(duel, finalNote)}
  <div class="vs">
    ${botCard(duel, entry, 'A', totals)}
    ${orderCard(entry)}
    ${botCard(duel, entry, 'B', totals)}
  </div>
  <div class="controls">
    <button data-action="restart">⏮ Restart</button>
    <button data-action="back">◀ Step back</button>
    <button class="primary" data-action="play">${playing ? '⏸ Pause' : '▶ Play'}</button>
    <button data-action="step">Step forward ▶</button>
    <label>Bot A <select id="botA">${botOptions(duel.botA)}</select></label>
    <label>Bot B <select id="botB">${botOptions(duel.botB)}</select></label>
    <label>Seed <input id="seedInput" type="number" value="${duel.seed}" style="width:130px"></label>
    <button data-action="newduel">New duel</button>
    <span style="font-weight:900;font-size:19px">Step ${step} / 60</span>
  </div>
  ${orderStrip(duel, step)}
  <div class="rules">
    <div class="rule"><b>30 orders</b> · 1–5 units · ceiling 8–28</div>
    <div class="rule"><b>24 capacity</b> each playing · cost <b>3 / unit</b></div>
    <div class="rule">Valid bid: <b>cost &lt; bid ≤ ceiling</b> · lowest wins</div>
    <div class="rule">Tie → <b>Seat A</b> · winner earns <b>bid − cost</b></div>
    <div class="rule">Same orders <b>twice, seats swapped</b></div>
  </div>`;
}

function botOptions(selectedId) {
  return BOTS.map((b) => `<option value="${b.id}" ${b.id === selectedId ? 'selected' : ''}>${esc(botDisplayName(b))}</option>`).join('');
}

// ---- Screen 2: Replay ------------------------------------------------------
// Step through a finished duel order by order; every row explains itself.
export function renderReplayScreen(duel, step, playing, replayHash) {
  const entry = duel.log[step - 1];
  const totals = runningTotals(duel, step);
  const seats = seatBots(duel, entry);
  const from = Math.max(0, Math.min(step - 3, 60 - 7));
  const rows = duel.log.slice(from, from + 7).map((e, k) => {
    const idx = from + k + 1;
    const s = seatBots(duel, e);
    const winner = e.winnerSeat ? s[e.winnerSeat] : null;
    return `<tr class="${idx === step ? 'cur' : ''}">
      <td>${idx}</td><td>P${e.playing} #${e.orderId}</td>
      <td>${e.units}u · ceil ${e.ceiling}</td>
      <td style="color:${s.A.color}">${e.bidA === null ? 'pass' : e.bidA}</td>
      <td style="color:${s.B.color}">${e.bidB === null ? 'pass' : e.bidB}</td>
      <td>${winner ? `<span style="color:${winner.color}">${esc(botDisplayName(winner))} +${e.profit}</span>` : '—'}</td>
      <td style="font-size:17px;color:var(--dim)">${esc(e.reason)}</td>
    </tr>`;
  }).join('');
  const match = replayHash === duel.hash;
  return `
  ${seedHashBanner(duel, `Replay step ${step}/60 · ${totals[duel.botA]} : ${totals[duel.botB]}`)}
  <h1 class="screen">REPLAY — why every order fell</h1>
  <div class="sub">Playing ${entry.playing}, order #${entry.orderId}: ${entry.units} units, ceiling ${entry.ceiling},
    cost ${entry.cost}. ${esc(botDisplayName(seats.A))} (Seat A) bid ${entry.bidA === null ? 'pass' : entry.bidA},
    ${esc(botDisplayName(seats.B))} (Seat B) bid ${entry.bidB === null ? 'pass' : entry.bidB} —
    <b>${esc(entry.reason)}</b>${entry.winnerSeat ? `, profit +${entry.profit}` : ''}.
    Capacity after: A ${entry.capacityA}/24 · B ${entry.capacityB}/24.</div>
  <table class="board">
    <tr><th>STEP</th><th>ORDER</th><th>SIZE</th><th>SEAT A BID</th><th>SEAT B BID</th><th>WINNER</th><th>WHY</th></tr>
    ${rows}
  </table>
  <div class="controls">
    <button data-action="restart">⏮ First</button>
    <button data-action="back">◀ Prev order</button>
    <button class="primary" data-action="play">${playing ? '⏸ Pause' : '▶ Play replay'}</button>
    <button data-action="step">Next order ▶</button>
    <button data-action="end">Last ⏭</button>
    <span style="font-weight:900;font-size:19px">Step ${step} / 60</span>
  </div>
  <div class="proof">
    <div class="p">✓ Re-ran seed + bots just now → hash #${replayHash}</div>
    <div class="p">${match ? '✓ Identical log — determinism proven' : '✗ Hash differs!'}</div>
    <div class="p">Same seed + same bots = same 60-entry log, always</div>
  </div>`;
}
