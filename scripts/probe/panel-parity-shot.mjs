// Menu and game-over shots under Canvas and WebGL (AF-0253).
//
//   npm run build && node scripts/probe/panel-parity-shot.mjs <outDir>
//
// Serves dist on port 4312 and saves one shot per renderer, viewport and state.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { chromiumLaunchOptions } from '../lib/browserLaunch.mjs';
import { startPreview } from '../play/lib/server.mjs';

const out = process.argv[2] ?? 'play-reports/AF-0253/parity';
mkdirSync(out, { recursive: true });
const server = await startPreview(4312);
const browser = await chromium.launch(chromiumLaunchOptions());
const sizes = { desktop: { width: 800, height: 600 }, phone: { width: 844, height: 390 } };
const over = {
  gameOver: true,
  score: 400,
  wave: 10,
  coinsEarned: 0,
  walletSaved: 0,
  cause: 'Swarmer',
  summary: { timeSurvived: 12, longestCombo: 2, enemiesKilled: 2, accuracy: 1, bossesKilled: 0 },
  newAchievements: [],
};
const results = {};
for (const renderer of ['canvas', 'webgl']) {
  for (const [name, viewport] of Object.entries(sizes)) {
    const context = await browser.newContext({ viewport, hasTouch: name === 'phone' });
    const page = await context.newPage();
    await page.goto(`${server.url}?e2e=1&fps=30&renderer=${renderer}`);
    await page.waitForFunction(() => window.__arena?.ready === true);
    for (const [state, data] of [
      ['menu', undefined],
      ['game-over', over],
    ]) {
      await page.evaluate(([d]) => window.__arena.control.startScene('MainMenuScene', d), [data]);
      await page.waitForTimeout(1500);
      const file = `${out}/${renderer}-${name}-${state}.png`;
      await page.screenshot({ path: file });
      results[`${renderer}-${name}-${state}`] = file;
    }
    await context.close();
  }
}
writeFileSync(`${out}/results.json`, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
await browser.close();
server.stop();
