// main.js — BotArena app shell: tabs, state, play/step controls.
// URL params (used for screenshots and shareable replays):
//   ?screen=arena|replay|leaderboard|version|developer
//   ?seed=20261223&a=taktik-v2&b=marge&step=41

import { runDuel } from './duel-engine.js';
import { compareBotVersions, runRoundRobinLeague } from './league-and-versions.js';
import { exportDuelLogJson, importDuelLogJson } from './log-export-import.js';
import { renderArenaScreen, renderReplayScreen } from './render-arena.js';
import { renderDeveloperScreen, renderLeaderboardScreen, renderVersionScreen } from './render-boards.js';

const params = new URLSearchParams(location.search);
const state = {
  screen: params.get('screen') || 'arena',
  seed: Number(params.get('seed')) || 20261223,
  botA: params.get('a') || 'marge',
  botB: params.get('b') || 'zufall',
  step: Math.min(60, Math.max(1, Number(params.get('step')) || 41)),
  playing: false,
  importMessage: '',
};
let duel = runDuel(state.botA, state.botB, state.seed);
let timer = null;

const SCREENS = [
  ['arena', '⚔ Arena'], ['replay', '⏪ Replay'], ['leaderboard', '🏆 Leaderboard'],
  ['version', '🔀 Version v1 vs v2'], ['developer', '🛠 Developer'],
];

function header() {
  const tabs = SCREENS.map(([id, label]) =>
    `<button data-screen="${id}" class="${state.screen === id ? 'on' : ''}">${label}</button>`).join('');
  return `<header class="top">
    <div><span class="logo"><span class="bot">BOT</span><span class="arena">ARENA</span></span>
    <span class="tagline"> sealed-bid duels · deterministic replays</span></div>
    <nav class="tabs">${tabs}</nav>
  </header>`;
}

function render() {
  let body = '';
  if (state.screen === 'arena') body = renderArenaScreen(duel, state.step, state.playing);
  else if (state.screen === 'replay') {
    // Re-run the duel from scratch: the hash must reproduce exactly.
    const rerun = runDuel(duel.botA, duel.botB, duel.seed);
    body = renderReplayScreen(duel, state.step, state.playing, rerun.hash);
  } else if (state.screen === 'leaderboard') body = renderLeaderboardScreen(runRoundRobinLeague());
  else if (state.screen === 'version') body = renderVersionScreen(compareBotVersions());
  else body = renderDeveloperScreen(duel, exportDuelLogJson(duel), state.importMessage);
  document.getElementById('app').innerHTML = header() + body +
    `<footer class="foot">BotArena — 30 sealed-bid orders, played twice with seats swapped.
     Same seed + same bots = same log hash #${duel.hash}. No network, no accounts, just bots.</footer>`;
}

function stopPlaying() {
  state.playing = false;
  if (timer) { clearInterval(timer); timer = null; }
}

function togglePlaying() {
  if (state.playing) { stopPlaying(); render(); return; }
  if (state.step >= 60) state.step = 1;
  state.playing = true;
  timer = setInterval(() => {
    if (state.step >= 60) { stopPlaying(); render(); return; }
    state.step++;
    render();
  }, 900);
  render();
}

document.addEventListener('click', (event) => {
  const tab = event.target.closest('[data-screen]');
  if (tab) { stopPlaying(); state.screen = tab.dataset.screen; render(); return; }
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  if (action === 'play') togglePlaying();
  else if (action === 'step') { stopPlaying(); state.step = Math.min(60, state.step + 1); render(); }
  else if (action === 'back') { stopPlaying(); state.step = Math.max(1, state.step - 1); render(); }
  else if (action === 'restart') { stopPlaying(); state.step = 1; render(); }
  else if (action === 'end') { stopPlaying(); state.step = 60; render(); }
  else if (action === 'newduel') {
    stopPlaying();
    state.botA = document.getElementById('botA').value;
    state.botB = document.getElementById('botB').value;
    state.seed = Number(document.getElementById('seedInput').value) || state.seed;
    duel = runDuel(state.botA, state.botB, state.seed);
    state.step = 1;
    render();
  } else if (action === 'export') {
    const blob = new Blob([exportDuelLogJson(duel)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `botarena-duel-${duel.seed}-${duel.hash}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  } else if (action === 'copy') {
    const box = document.getElementById('logBox');
    box.select();
    navigator.clipboard?.writeText(box.value);
    state.importMessage = 'Copied the full duel log JSON.';
    render();
  } else if (action === 'import') {
    const text = document.getElementById('logBox').value;
    const result = importDuelLogJson(text);
    if (result.ok) {
      duel = result.duel;
      state.botA = duel.botA; state.botB = duel.botB; state.seed = duel.seed;
      state.step = 60;
      state.importMessage = `✓ Import verified — replay reproduces hash #${result.hash}. Open Replay to step through it.`;
    } else {
      state.importMessage = `✗ Import rejected: ${result.error}`;
    }
    render();
  }
});

render();
