// Colour splats (AF-0366): before/after screenshots.
//
//   npm run build && npx vite preview --port 4173 --strictPort &   # serves /arena-fight/
//   node scripts/probe/splat-shots.mjs <outDir> <tag>
//   ARENA_URL=http://localhost:4174/arena-fight/ node scripts/probe/splat-shots.mjs <outDir> before
//
// For each renderer (Canvas, WebGL), quality (High, Low) and effects (full, reduced) it
// kills one foe of every type in two rows, plus a swarmer and a slime next to a live
// poison puddle on the third row, then saves the canvas. A build without splats gives
// the "before" set with the same script.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { chromiumLaunchOptions } from '../lib/browserLaunch.mjs';

const out = process.argv[2] ?? '/tmp/AF-0366';
const tag = process.argv[3] ?? 'after';
const base = process.env.ARENA_URL ?? 'http://localhost:4173/arena-fight/';
mkdirSync(out, { recursive: true });

const TYPES = [
  'Swarmer',
  'SplitterChild',
  'Splitter',
  'Dasher',
  'Firecaster',
  'Tank',
  'Bomber',
  'Healer',
  'Summoner',
  'Shielded',
  'Teleporter',
  'Sniper',
  'Egg',
  'Slime',
];

const browser = await chromium.launch(chromiumLaunchOptions());
for (const renderer of ['canvas', 'webgl']) {
  for (const quality of ['high', 'low']) {
    for (const reduce of [0, 1]) {
      const page = await (
        await browser.newContext({ viewport: { width: 800, height: 600 } })
      ).newPage();
      await page.goto(
        `${base}?e2e=1&fps=30&renderer=${renderer}&quality=${quality}&reduceEffects=${reduce}`,
      );
      await page.waitForFunction(() => window.__arena?.ready === true);
      await page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
      await page.waitForFunction(() => window.__arena.state?.player, null, { timeout: 30_000 });
      await page.evaluate((types) => {
        const c = window.__arena.control;
        c.holdSpawns();
        c.clearEnemies();
        c.placePlayer(400, 560);
        const at = (i) => [70 + (i % 7) * 110, i < 7 ? 120 : 240];
        types.forEach((t, i) => {
          const [x, y] = at(i);
          c.spawnFoe(t, x, y);
        });
        c.spawnFoe('Swarmer', 300, 400);
        c.spawnFoe('Dasher', 500, 400);
        c.hitFoes(999);
        c.spawnPoisonPuddle(400, 400);
      }, TYPES);
      await page.waitForTimeout(900);
      await page.locator('canvas').screenshot({
        path: `${out}/${tag}-${renderer}-${quality}-${reduce ? 'reduced' : 'full'}.png`,
      });
      await page.close();
    }
  }
}
await browser.close();
console.log(`saved 8 ${tag} shots in ${out} (types: ${TYPES.length})`);
