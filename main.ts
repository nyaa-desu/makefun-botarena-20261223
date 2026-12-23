// main.ts — BotArena entry point (Node 22, standard library only).
// BotArena is a static browser app: game/index.html plus ES modules under
// game/src/ (duel engine, bots, screens), no build step, no network.
// This program hands the entry in: it copies game/ and screenshots/ from
// beside this file into /output and writes /output/dossier.json with
// make.fun's vendored buildDossier, unchanged, so the gate's rebuild
// matches byte for byte.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Local play:   python3 -m http.server --directory game  (then open it)

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Copy only our own named outputs; never delete or chmod /output itself.
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's caps: dossier source text, screenshot count/size, game tree.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`BotArena: wrote game/, screenshots/ and dossier.json (${dossier.length} bytes) to ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`BotArena: buildDossier refused this entry: ${err.message}`);
  console.error('Check: 3-4 screenshots, each <= 256 KiB, long side <= 1280, short side >= 480;');
  console.error('game/index.html present and <= 1 MiB; no symlinks under game/.');
  process.exitCode = 1;
}
