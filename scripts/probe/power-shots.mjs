// Super power (AF-0370): screenshots of the HUD bar, a storm and the touch ZAP button.
//
//   npm run build && node scripts/probe/power-shots.mjs <outDir> [port]
//
// Desktop 800x600 (Canvas and WebGL, High quality and Low): the empty bar, the full bar,
// and a storm caught a few steps in (the scene is frozen right after so the bolts are
// on screen). Phone 844x390 with two weapons: SW and ZAP dimmed (bar not full) and lit
// (bar full), so the button's place next to the sticks, DASH, SW and pause is visible.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { chromiumLaunchOptions } from '../lib/browserLaunch.mjs';
import { startPreview } from '../play/lib/server.mjs';

const out = process.argv[2] ?? '/tmp/af0370-shots/probe';
const port = Number(process.argv[3] ?? 4321);
mkdirSync(out, { recursive: true });

const server = await startPreview(port);
const browser = await chromium.launch(chromiumLaunchOptions());
const steps = (page, n) =>
  page.evaluate(async (count) => {
    const from = window.__arena.steps;
    while (window.__arena.steps < from + count) await new Promise((r) => setTimeout(r, 10));
  }, n);
let saved = 0;

async function open(opts, query) {
  const context = await browser.newContext(opts);
  const page = await context.newPage();
  const ctl = (name, ...args) =>
    page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);
  await page.goto(`${server.url}?e2e=1&fps=30&seed=7${query}`);
  await page.waitForFunction(() => window.__arena?.ready === true);
  await ctl('startRun', {
    startWave: 1,
    loadout: { weapons: ['pistol', 'shotgun'], mods: [null, null] },
  });
  await page.waitForFunction(() => window.__arena.state?.player?.weapon === 'pistol');
  await ctl('holdSpawns');
  await ctl('clearEnemies');
  return { context, page, ctl };
}

async function stage(page, type, list) {
  await page.evaluate(
    ([t, items]) => {
      const { x, y } = window.__arena.state.player;
      for (const [dx, dy] of items) window.__arena.control.spawnFoe(t, x + dx, y + dy);
    },
    [type, list],
  );
  await steps(page, 1);
}

const shot = async (page, name) => {
  await page.screenshot({ path: `${out}/${name}.png` });
  saved++;
};

for (const renderer of ['canvas', 'webgl']) {
  for (const quality of ['high', 'low']) {
    const { context, page, ctl } = await open(
      { viewport: { width: 800, height: 600 } },
      `&renderer=${renderer}&quality=${quality}&reduceEffects=0`,
    );
    const tag = `desktop-${renderer}-${quality}`;
    await shot(page, `${tag}-empty`);
    await ctl('fillPower');
    await steps(page, 3);
    await shot(page, `${tag}-full`);
    await stage(page, 'Tank', [
      [70, -20],
      [-90, 30],
      [20, 90],
      [-40, -90],
      [130, 60],
      [-150, -40],
    ]);
    await ctl('releasePower');
    await steps(page, 6);
    await ctl('freeze', true);
    await shot(page, `${tag}-storm`);
    await context.close();
  }
}

for (const [label, ready] of [
  ['dim', false],
  ['ready', true],
]) {
  const { context, page, ctl } = await open(
    { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true },
    '&renderer=canvas&quality=high',
  );
  if (ready) await ctl('fillPower');
  else await kills(page, 7);
  await steps(page, 3);
  await shot(page, `mobile-${label}`);
  if (ready) {
    await stage(page, 'Tank', [
      [70, -20],
      [-90, 30],
      [20, 90],
      [-40, -90],
    ]);
    await ctl('releasePower');
    await steps(page, 6);
    await ctl('freeze', true);
    await shot(page, 'mobile-storm');
  }
  await context.close();
}

async function kills(page, n) {
  await page.evaluate((count) => {
    const c = window.__arena.control;
    for (let i = 0; i < count; i++) c.spawnFoe('Swarmer', 40 + i * 24, 560);
    c.hitFoes(999);
  }, n);
}

await browser.close();
server.stop();
console.log(`saved ${saved} shots in ${out}`);
