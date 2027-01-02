// Kill messages (AF-0368): before/after screenshots.
//
//   npm run build && npx vite preview --port 4175 --strictPort &   # serves /arena-fight/
//   ARENA_URL=http://localhost:4175/arena-fight/ node scripts/probe/kill-message-shots.mjs <outDir> after
//   ARENA_URL=http://localhost:4174/arena-fight/ node scripts/probe/kill-message-shots.mjs <outDir> before
//
// For each viewport (800x600, 844x390 touch), renderer (Canvas, WebGL), quality
// (High, Low) and effects (full, reduced) it saves two full-canvas shots: a normal wave
// and a boss wave, each right after five kills in one step (AWESOME, next to the
// combo text; the boss bar is up in the boss wave). A build without kill messages
// gives the "before" set from the same script.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { chromiumLaunchOptions } from '../lib/browserLaunch.mjs';

const out = process.argv[2] ?? '/tmp/AF-0368';
const tag = process.argv[3] ?? 'after';
const base = process.env.ARENA_URL ?? 'http://localhost:4173/arena-fight/';
mkdirSync(out, { recursive: true });

const VIEWPORTS = {
  desktop: { viewport: { width: 800, height: 600 } },
  mobile: { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true },
};

const browser = await chromium.launch(chromiumLaunchOptions());
let saved = 0;
for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
  for (const renderer of ['canvas', 'webgl']) {
    for (const quality of ['high', 'low']) {
      for (const reduce of [0, 1]) {
        const context = await browser.newContext(vp);
        const page = await context.newPage();
        const ctl = (name, ...args) =>
          page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);
        await page.goto(
          `${base}?e2e=1&fps=30&seed=7&renderer=${renderer}&quality=${quality}&reduceEffects=${reduce}`,
        );
        await page.waitForFunction(() => window.__arena?.ready === true);
        for (const scene of ['wave', 'boss']) {
          await ctl('startRun', { startWave: scene === 'boss' ? 10 : 1 });
          await page.waitForFunction(() => window.__arena.state?.player);
          if (scene === 'boss') {
            await page.waitForFunction(() => window.__arena.bossBarInfo() !== null, null, {
              timeout: 30_000,
            });
          }
          await page.waitForTimeout(500);
          await ctl('holdSpawns');
          await ctl('clearEnemies');
          const width = await page.evaluate(() => window.__arena.viewportInfo().game.width);
          await ctl('placePlayer', width / 2, 440);
          await ctl('holdPlayerAt', width / 2, 440);
          await page.evaluate((w) => {
            const c = window.__arena.control;
            for (let i = 0; i < 5; i++) c.spawnFoe('Swarmer', w / 2 - 60 + i * 30, 300);
            c.hitFoes(999);
          }, width);
          await page.waitForTimeout(350); // the pop (High) has settled
          await ctl('freeze', true);
          await page.screenshot({
            path: `${out}/${tag}-${vpName}-${scene}-${renderer}-${quality}-${reduce ? 'reduced' : 'full'}.png`,
          });
          saved++;
          await ctl('freeze', false);
        }
        await context.close();
      }
    }
  }
}
await browser.close();
console.log(`saved ${saved} ${tag} shots in ${out}`);
