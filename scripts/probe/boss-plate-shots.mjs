// Boss plate / emblem probe (AF-0252).
//
//   npm run build && node scripts/probe/boss-plate-shots.mjs <outDir> [port] [--missing] [--quality=low]
//
// For each renderer (canvas, webgl) and viewport (desktop 800x600, mobile 844x390)
// sets a 7-digit score, jumps to boss waves 10 (Warden, shortest), 20, 40, 90 (the
// longest non-final names), 100 (final, longest banner) and screenshots about
// 0.1 s, 0.7 s and 1.5 s after startBossWave; WebGL only runs wave 100. Prints the
// plate, text and HUD bounds at 700 ms and fails on any overlap. Prints page errors. `--missing` blocks both art files to check the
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
const WAVES = [10, 20, 40, 90, 100];
const SCORE = 9999999;
let overlaps = 0;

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
      for (const wave of renderer === 'webgl' ? [100] : WAVES) {
        const t0 = await page.evaluate(
          ([w, score]) => {
            window.__arena.control.setScore(score);
            window.__arena.control.jumpToWave(w);
            return performance.now();
          },
          [wave, SCORE],
        );
        for (const t of TIMES) {
          await page.waitForFunction(([a, ms]) => performance.now() - a >= ms, [t0, t]);
          const name = `${renderer}-${vpName}-w${wave}-${t}ms${missing ? '-missing' : ''}${quality ? `-${quality}` : ''}.png`;
          await page.screenshot({ path: `${out}/${name}` });
          if (t === 700 && !missing) {
            const info = await page.evaluate(() => window.__arena.bannerInfo());
            if (info) {
              const { plate: p } = info;
              const bad = [];
              if (info.text.l < p.l + 75 + 8) bad.push('text-left-pad');
              if (info.text.r > p.r - 18 - 8) bad.push('text-right-pad');
              if (p.l < info.score.r) bad.push('score');
              if (p.r > Math.min(info.wave.l, info.combo.l)) bad.push('wave/combo');
              if (info.menu && p.l < info.menu.r) bad.push('menu');
              if (bad.length) overlaps++;
              const f = (n) => Math.round(n);
              console.log(
                `${name} plate ${f(p.l)}..${f(p.r)} text ${f(info.text.l)}..${f(info.text.r)} ${info.fontSize} score.r ${f(info.score.r)} wave.l ${f(info.wave.l)} combo.l ${f(info.combo.l)}${bad.length ? ` OVERLAP ${bad}` : ''}`,
              );
            }
          }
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
console.log(errors ? `${errors} errors` : 'no errors', overlaps ? `${overlaps} overlaps` : '');
process.exit(errors || overlaps ? 1 : 0);
