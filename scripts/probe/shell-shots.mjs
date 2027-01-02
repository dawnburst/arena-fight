// Shell casings (AF-0367): before/after screenshots.
//
//   npm run build && npx vite preview --port 4173 --strictPort &   # serves /arena-fight/
//   node scripts/probe/shell-shots.mjs <outDir> <tag>
//   ARENA_URL=http://localhost:4174/arena-fight/ node scripts/probe/shell-shots.mjs <outDir> before
//
// For each renderer (Canvas, WebGL), quality (High, Low) and effects (full, reduced) it
// saves two zoomed crops around the player: a shotgun blast (three pulls) next to a coin,
// and a second of rapid fire. A build without shells gives the "before" set with the
// same script.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { chromiumLaunchOptions } from '../lib/browserLaunch.mjs';

const out = process.argv[2] ?? '/tmp/AF-0367';
const tag = process.argv[3] ?? 'after';
const base = process.env.ARENA_URL ?? 'http://localhost:4173/arena-fight/';
mkdirSync(out, { recursive: true });

const CLIP = { x: 250, y: 290, width: 330, height: 220 };
const browser = await chromium.launch(chromiumLaunchOptions());
let saved = 0;
for (const renderer of ['canvas', 'webgl']) {
  for (const quality of ['high', 'low']) {
    for (const reduce of [0, 1]) {
      const context = await browser.newContext({
        viewport: { width: 800, height: 600 },
        deviceScaleFactor: 2,
      });
      const page = await context.newPage();
      const ctl = (name, ...args) =>
        page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);
      await page.goto(
        `${base}?e2e=1&fps=30&renderer=${renderer}&quality=${quality}&reduceEffects=${reduce}`,
      );
      await page.waitForFunction(() => window.__arena?.ready === true);
      for (const [scene, weapon] of [
        ['shotgun', 'shotgun'],
        ['rapid', 'rapid'],
      ]) {
        await ctl('startRun', {
          startWave: 1,
          loadout: { weapons: [weapon, null], mods: [null, null] },
        });
        await page.waitForFunction((w) => window.__arena.state?.player?.weapon === w, weapon);
        await ctl('holdSpawns');
        await ctl('clearEnemies');
        await ctl('placePlayer', 400, 400);
        await ctl('holdPlayerAt', 400, 400);
        if (scene === 'shotgun') {
          // Three blasts 450 ms apart. The coins are dropped on the floor where casings
          // land (south-east of the gun) and the scene is frozen in the same tick, so the
          // coin magnet has not pulled them away: a casing must sit under a coin.
          for (let i = 0; i < 3; i++) {
            await ctl('fireShots', 1);
            await page.waitForTimeout(i < 2 ? 450 : 800);
          }
          await ctl('spawnProbeCoin', 'small', 440, 422);
          await ctl('spawnProbeCoin', 'small', 418, 436);
          await ctl('freeze', true);
        } else {
          await ctl('input', { fire: true, aim: 0 });
          await page.waitForTimeout(1300);
          await ctl('input', { fire: false });
        }
        await page.screenshot({
          path: `${out}/${tag}-${scene}-${renderer}-${quality}-${reduce ? 'reduced' : 'full'}.png`,
          clip: CLIP,
        });
        saved++;
        await ctl('freeze', false);
        await ctl('input', null);
      }
      await context.close();
    }
  }
}
await browser.close();
console.log(`saved ${saved} ${tag} shots in ${out}`);
