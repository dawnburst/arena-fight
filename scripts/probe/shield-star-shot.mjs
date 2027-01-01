// Shield star vs its Arcade body (AF-0249).
//
//   npm run build && npx vite preview --port 4173 --strictPort &   # serves /arena-fight/
//   node scripts/probe/shield-star-shot.mjs <outDir> [tag]
//
// Parks the gold star mid-arena at a few angles/scales, prints the drawn centre
// against the body centre, and saves a zoomed crop with the Arcade debug body on.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { chromiumLaunchOptions } from '../lib/browserLaunch.mjs';

const out = process.argv[2] ?? 'play-reports/AF-0249';
const tag = process.argv[3] ?? 'shot';
const url = process.env.ARENA_URL ?? 'http://localhost:4173/arena-fight/?e2e=1&fps=30';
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
await page.evaluate(() => window.__arena.control.holdSpawns());
await page.evaluate(() => window.__arena.control.placePlayer(100, 500));
for (const [angle, scale] of [
  [0, 1],
  [90, 1],
  [37, 0.9],
  [200, 1.15],
]) {
  const m = await page.evaluate(
    ([a, s]) => window.__arena.control.probeShieldStar(400, 300, a, s),
    [angle, scale],
  );
  const d = (a, b) => (a - b).toFixed(2);
  console.log(
    `${tag} angle ${angle} scale ${scale}: drawn-body (${d(m.drawnX, m.bodyX)}, ${d(m.drawnY, m.bodyY)}) bounds-body (${d(m.boundsX, m.bodyX)}, ${d(m.boundsY, m.bodyY)}) pos-body (${d(m.posX, m.bodyX)}, ${d(m.posY, m.bodyY)})`,
  );
  await page.evaluate(() => window.__arena.showPhysicsDebug());
  await page.waitForTimeout(150);
  const box = await page.locator('canvas').boundingBox();
  await page.screenshot({
    path: `${out}/star-${tag}-a${angle}.png`,
    clip: { x: box.x + 400 - 30, y: box.y + 300 - 30, width: 60, height: 60 },
  });
}
await browser.close();
