// Debug screenshots of the player's Arcade body (AF-0112).
//
//   npm run build && npx vite preview --port 4173 --strictPort &   # serves /arena-fight/
//   node scripts/probe/player-hitbox-shot.mjs <outDir> [skin]
//
// Starts a run with the e2e hook, turns Arcade debug drawing on, parks the
// player mid-arena and saves a zoomed crop per direction (idle pose).
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { chromiumLaunchOptions } from '../lib/browserLaunch.mjs';

const out = process.argv[2] ?? 'play-reports/AF-0112/shots';
const url = process.env.ARENA_URL ?? 'http://localhost:4173/arena-fight/?e2e=1&fps=30';
const DIRS = (process.env.DIRS ?? 'south,east,north,west').split(',');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch(chromiumLaunchOptions());
const page = await (
  await browser.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 4 })
).newPage();
await page.goto(url);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForFunction(() => window.__arena?.ready === true);
await page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
await page.waitForFunction(() => window.__arena.state?.player, null, { timeout: 30_000 });
await page.evaluate(() => window.__arena.control.placePlayer(400, 300));
for (const dir of DIRS) {
  await page.evaluate((d) => window.__arena.playerBodyProbe(d, 'idle'), dir);
  await page.evaluate(() => window.__arena.showPhysicsDebug());
  await page.waitForTimeout(150);
  const box = await page.locator('canvas').boundingBox();
  await page.screenshot({
    path: `${out}/player-${dir}.png`,
    clip: { x: box.x + 400 - 40, y: box.y + 300 - 50, width: 80, height: 100 },
  });
}
await browser.close();
