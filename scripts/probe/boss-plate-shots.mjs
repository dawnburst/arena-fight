// Boss plate / emblem probe (AF-0252).
//
//   npm run build && node scripts/probe/boss-plate-shots.mjs <outDir> [port] [--missing] [--quality=low]
//
// For each renderer (canvas, webgl) and viewport (desktop 800x600, mobile 844x390)
// jumps to wave 10 and wave 100 and screenshots about 0.1 s, 0.7 s and 1.5 s after
// startBossWave. Prints page errors. `--missing` blocks both art files to check the
// text-only fallback.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { chromiumLaunchOptions } from '../lib/browserLaunch.mjs';
import { startPreview } from '../play/lib/server.mjs';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
const out = args[0] ?? 'play-reports/AF-0252';
const port = Number(args[1] ?? 4330);
const missing = flags.includes('--missing');
const quality = flags.find((f) => f.startsWith('--quality='))?.slice(10);
mkdirSync(out, { recursive: true });

const VIEWPORTS = {
  desktop: { viewport: { width: 800, height: 600 } },
  mobile: { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true },
};
const TIMES = [100, 700, 1500];

const server = await startPreview(port);
const browser = await chromium.launch(chromiumLaunchOptions());
let errors = 0;
try {
  for (const renderer of ['canvas', 'webgl']) {
    for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
      const context = await browser.newContext(vp);
      const page = await context.newPage();
      page.on('pageerror', (e) => {
        errors++;
        console.log('PAGEERROR', e.message);
      });
      page.on('console', (m) => {
        if (m.type() === 'error' && !(missing && /404|Failed to load/.test(m.text()))) {
          errors++;
          console.log('CONSOLE', m.text());
        }
      });
      if (missing) await page.route(/boss-(plate|emblems)\.png/, (r) => r.abort());
      const q = quality ? `&quality=${quality}` : '';
      await page.goto(`${server.url}?e2e=1&fps=30&renderer=${renderer}${q}`);
      await page.waitForFunction(() => window.__arena?.ready === true);
      await page.evaluate(() =>
        window.__arena.control.startRun({
          loadout: { weapons: ['pistol', 'spread'], mods: [null, null] },
        }),
      );
      await page.waitForFunction(() => window.__arena.state?.player, null, { timeout: 30_000 });
      await page.waitForTimeout(500);
      for (const wave of [10, 100]) {
        const t0 = await page.evaluate((w) => {
          window.__arena.control.jumpToWave(w);
          return performance.now();
        }, wave);
        for (const t of TIMES) {
          await page.waitForFunction(([a, ms]) => performance.now() - a >= ms, [t0, t]);
          const name = `${renderer}-${vpName}-w${wave}-${t}ms${missing ? '-missing' : ''}${quality ? `-${quality}` : ''}.png`;
          await page.screenshot({ path: `${out}/${name}` });
        }
        await page.waitForTimeout(2500);
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
  server.stop();
}
console.log(errors ? `${errors} errors` : 'no errors');
process.exit(errors ? 1 : 0);
