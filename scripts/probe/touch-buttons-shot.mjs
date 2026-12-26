// Touch button contrast probe (AF-0219).
//
//   npm run build && node scripts/probe/touch-buttons-shot.mjs <outDir> [port]
//
// Mobile viewport, two-weapon loadout. Shoots grass and boss lava, idle and with
// DASH held, then measures from the screenshot pixels: label-to-disc and
// rim-to-disc WCAG contrast per button.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { CFG } from '../../src/config.js';
import { touchScaleFor } from '../../src/input/touchControls.js';
import { chromiumLaunchOptions } from '../lib/browserLaunch.mjs';
import { startPreview } from '../play/lib/server.mjs';

const out = process.argv[2] ?? 'play-reports/AF-0219/probe';
const port = Number(process.argv[3] ?? 4320);
mkdirSync(out, { recursive: true });

// Runs in the page: decode the PNG, then measure each button.
async function analyze({ b64, btns, scale }) {
  const lin = (v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const L = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const ratio = (a, b) => {
    const [hi, lo] = [L(a), L(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const median = (arr) => [...arr].sort((a, b) => a - b)[Math.floor(arr.length / 2)];
  const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
  const cv = new OffscreenCanvas(bmp.width, bmp.height);
  const ctx = cv.getContext('2d');
  ctx.drawImage(bmp, 0, 0);
  const data = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
  const px = (x, y) => {
    const i = (bmp.width * Math.round(y) + Math.round(x)) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  };
  const res = {};
  for (const [name, btn] of Object.entries(btns)) {
    const r = btn.r * scale;
    const cx = btn.x * scale;
    const cy = btn.y * scale;
    const disc = [0, 1, 2].map((ch) => {
      const v = [];
      for (let a = 0; a < 360; a += 15) {
        const rad = (a * Math.PI) / 180;
        if (Math.abs(Math.sin(rad)) < 0.5) continue;
        v.push(px(cx + Math.cos(rad) * r * 0.78, cy + Math.sin(rad) * r * 0.78)[ch]);
      }
      return median(v);
    });
    const rims = [];
    for (let a = 0; a < 360; a += 15) {
      const rad = (a * Math.PI) / 180;
      let best = null;
      for (let d = -2.5; d <= 2.5; d += 0.5) {
        const c = px(cx + Math.cos(rad) * (r + d), cy + Math.sin(rad) * (r + d));
        if (!best || ratio(c, disc) > ratio(best, disc)) best = c;
      }
      rims.push(best);
    }
    const rim = [0, 1, 2].map((ch) => median(rims.map((c) => c[ch])));
    let label = null;
    for (let y = cy - r * 0.3; y <= cy + r * 0.3; y++) {
      for (let x = cx - r * 0.7; x <= cx + r * 0.7; x++) {
        const c = px(x, y);
        if (!label || ratio(c, disc) > ratio(label, disc)) label = c;
      }
    }
    res[name] = {
      label: +ratio(label, disc).toFixed(2),
      rim: +ratio(rim, disc).toFixed(2),
      disc,
    };
  }
  return res;
}

const server = await startPreview(port);
const browser = await chromium.launch(chromiumLaunchOptions());
try {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto(`${server.url}?e2e=1&fps=30`);
  await page.waitForFunction(() => window.__arena?.ready === true);
  const loadout = { weapons: ['pistol', 'spread'], mods: [null, null] };
  const results = {};
  for (const [bg, wave] of [
    ['grass', 1],
    ['lava', 10],
  ]) {
    await page.evaluate(
      ([l, w]) => window.__arena.control.startRun({ loadout: l, startWave: w }),
      [loadout, wave],
    );
    await page.waitForFunction(() => window.__arena.state?.player, null, { timeout: 30_000 });
    if (wave === 10) await page.waitForFunction(() => !!window.__arena.state?.boss);
    await page.waitForTimeout(2500);
    const info = await page.evaluate(() => window.__arena.viewportInfo());
    const k = touchScaleFor(info.displayHeight);
    const T = CFG.touch;
    const w = info.game.width;
    const h = info.game.height;
    const R = T.stickRadiusCss * k;
    const inset = T.hintInsetCss * k;
    const margin = T.buttonMarginCss * k;
    const gap = 10 * k;
    const dash = { r: T.dashRadiusCss * k };
    const sw = { r: T.switchRadiusCss * k };
    const pause = { r: T.pauseRadiusCss * k };
    const rightY = h - inset - R;
    dash.x = w - margin - dash.r;
    dash.y = rightY - R - dash.r - gap;
    sw.x = margin + sw.r;
    sw.y = rightY - R - sw.r - gap;
    pause.x = dash.x;
    pause.y = Math.max(pause.r + margin, dash.y - dash.r - pause.r - gap);
    const css = info.rect.width / w; // logical -> CSS px
    const btns = { DASH: dash, SW: sw, pause };
    for (const state of ['idle', 'held']) {
      if (state === 'held') {
        await page.mouse.move(dash.x * css, dash.y * css);
        await page.mouse.down();
        await page.waitForTimeout(400);
      }
      const shot = await page.screenshot({ path: `${out}/${bg}-${state}.png` });
      const r = await page.evaluate(analyze, { b64: shot.toString('base64'), btns, scale: css });
      for (const [name, v] of Object.entries(r)) results[`${bg} ${state} ${name}`] = v;
      if (state === 'held') await page.mouse.up();
    }
  }
  for (const [k, v] of Object.entries(results)) {
    console.log(`${k.padEnd(18)} label ${v.label}  rim ${v.rim}  disc ${v.disc}`);
  }
} finally {
  await browser.close();
  server.stop();
}
