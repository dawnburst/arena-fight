#!/usr/bin/env node
// Gift max-HP penalty check (backlog AF-0084, docs/autodev/DESIGN.md §5.8).
//
// AF-0163: a Steel Plate gift adds a temporary heart that soaks hits first and
// is removed at expiry (3/3 -> 4/4 -> 3/3; 2/3 -> 3/4 -> 2/3).
//
//   node scripts/play/giftHpCheck.mjs [--seed 31] [--port 4313] [--no-build]
//
// Under the fake clock (enemies cleared every step) a 30 s gift mod is granted
// through the real activate path and left to expire through the real update
// loop. Asserts HP before -> during -> after expiry for: Glass Cannon at full
// HP (3/3 -> 2/2 -> 3/3), with Steel Plate (4/4 -> 3/3 -> 4/4), at 2/3 (-> 2/3),
// hit during the gift (-> 2/3), Phoenix revive (-> 1/3), a death without
// Phoenix, Steel Plate gift (3/3 -> 3/4 -> 3/3), a back-to-back grant, a 10 s
// pause mid-gift (restore at the shifted expiry), and a fresh run starting with
// no debt. Exits 1 on failure.

import { chromium } from '@playwright/test';
import { chromiumLaunchOptions } from '../lib/browserLaunch.mjs';
import { buildGame, startPreview } from './lib/server.mjs';
import { bootPage, parseLoadout } from './lib/session.mjs';

const argv = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : dflt;
};
const seed = Number(opt('seed', 31));
const port = Number(opt('port', 4313));
const GIFT_MS = 30_000;

// Advance in small steps, clearing enemies so only the scripted hits land.
async function step(page, ms) {
  for (let left = ms; left > 0; left -= 100) {
    await page.clock.runFor(Math.min(100, left));
    await page.evaluate(() => window.__arena.control.clearEnemies());
  }
}

const hp = (page) =>
  page.evaluate(() => {
    const s = window.__arena.state;
    return {
      hp: s.player.hp,
      maxHp: s.player.maxHp,
      tempMod: s.player.tempMod,
      debt: s.player.tempModHpDebt,
      gameOver: s.gameOver,
    };
  });
const fmt = (s) => `${s.hp}/${s.maxHp}`;
const seq = (...states) => states.map(fmt).join();
const ctl = (page, name, ...args) =>
  page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);

// Hold the key a few frames like a player (a bare press can be missed).
async function tapKey(page, key) {
  await page.keyboard.down(key);
  await step(page, 100);
  await page.keyboard.up(key);
  await step(page, 150);
}

async function startRun(page, spec) {
  await page.evaluate((o) => window.__arena.control.startRun(o), {
    loadout: parseLoadout(spec),
    startWave: 1,
  });
  for (let i = 0; i < 400; i++) {
    await page.clock.runFor(50);
    if (await page.evaluate(() => !!window.__arena.state?.player)) break;
  }
  await step(page, 500);
}

// Each case returns { trace, ok }.
const cases = [
  {
    name: 'glass-cannon full hp (AC1)',
    spec: 'pistol',
    async run(page) {
      const a = await hp(page);
      await ctl(page, 'grantGiftMod', 'glass-cannon');
      const b = await hp(page);
      await step(page, GIFT_MS + 500);
      const c = await hp(page);
      return { trace: [a, b, c], ok: seq(a, b, c) === '3/3,2/2,3/3' && !c.tempMod };
    },
  },
  {
    name: 'glass-cannon + steel-plate (AC2)',
    spec: 'pistol+steel-plate',
    async run(page) {
      const a = await hp(page);
      await ctl(page, 'grantGiftMod', 'glass-cannon');
      const b = await hp(page);
      await step(page, GIFT_MS + 500);
      const c = await hp(page);
      return { trace: [a, b, c], ok: seq(a, b, c) === '4/4,3/3,4/4' };
    },
  },
  {
    name: 'glass-cannon at 2/3 (AC3)',
    spec: 'pistol',
    async run(page) {
      await ctl(page, 'setPlayerHp', 2);
      const a = await hp(page);
      await ctl(page, 'grantGiftMod', 'glass-cannon');
      const b = await hp(page);
      await step(page, GIFT_MS + 500);
      const c = await hp(page);
      return { trace: [a, b, c], ok: seq(a, b, c) === '2/3,2/2,2/3' };
    },
  },
  {
    name: 'hit during the gift (AC4)',
    spec: 'pistol',
    async run(page) {
      const a = await hp(page);
      await ctl(page, 'grantGiftMod', 'glass-cannon');
      const b = await hp(page);
      await ctl(page, 'hurtPlayer', 1);
      const c = await hp(page);
      await step(page, GIFT_MS + 500);
      const d = await hp(page);
      return { trace: [a, b, c, d], ok: seq(a, b, c, d) === '3/3,2/2,1/2,2/3' };
    },
  },
  {
    name: 'death during the gift without phoenix (AC5)',
    spec: 'pistol',
    async run(page) {
      await ctl(page, 'grantGiftMod', 'glass-cannon');
      await ctl(page, 'hurtPlayer', 2);
      const c = await hp(page);
      return { trace: [c], ok: c.gameOver === true };
    },
  },
  {
    name: 'phoenix revive during the gift (AC5)',
    spec: 'pistol+phoenix',
    async run(page) {
      await ctl(page, 'grantGiftMod', 'glass-cannon');
      const b = await hp(page);
      await ctl(page, 'hurtPlayer', 2);
      const c = await hp(page);
      await step(page, GIFT_MS + 500);
      const d = await hp(page);
      return {
        trace: [b, c, d],
        ok: !c.gameOver && c.debt === 0 && seq(b, d) === '2/2,1/3',
      };
    },
  },
  {
    name: 'steel-plate gift at full hp (AF-0163)',
    spec: 'pistol',
    async run(page) {
      const a = await hp(page);
      await ctl(page, 'grantGiftMod', 'steel-plate');
      const b = await hp(page);
      await step(page, GIFT_MS + 500);
      const c = await hp(page);
      return { trace: [a, b, c], ok: seq(a, b, c) === '3/3,4/4,3/3' };
    },
  },
  {
    name: 'steel-plate gift at 2/3 is no permanent heal (AF-0163)',
    spec: 'pistol',
    async run(page) {
      await ctl(page, 'setPlayerHp', 2);
      const a = await hp(page);
      await ctl(page, 'grantGiftMod', 'steel-plate');
      const b = await hp(page);
      await step(page, GIFT_MS + 500);
      const c = await hp(page);
      return { trace: [a, b, c], ok: seq(a, b, c) === '2/3,3/4,2/3' };
    },
  },
  {
    name: 'steel-plate gift: one hit, two hits (AF-0163)',
    spec: 'pistol',
    async run(page) {
      await ctl(page, 'grantGiftMod', 'steel-plate');
      await ctl(page, 'hurtPlayer', 1);
      const a = await hp(page);
      await step(page, GIFT_MS + 500);
      const b = await hp(page);
      await startRun(page, 'pistol');
      await ctl(page, 'grantGiftMod', 'steel-plate');
      await ctl(page, 'hurtPlayer', 2);
      const c = await hp(page);
      await step(page, GIFT_MS + 500);
      const d = await hp(page);
      return { trace: [a, b, c, d], ok: seq(a, b, c, d) === '3/4,3/3,2/4,2/3' };
    },
  },
  {
    name: 'glass-cannon loadout + steel-plate gift (AF-0163)',
    spec: 'pistol+glass-cannon',
    async run(page) {
      const a = await hp(page);
      await ctl(page, 'grantGiftMod', 'steel-plate');
      const b = await hp(page);
      await step(page, GIFT_MS + 500);
      const c = await hp(page);
      return { trace: [a, b, c], ok: seq(a, b, c) === '2/2,3/3,2/2' };
    },
  },
  {
    name: 'phoenix revive during the steel-plate gift (AF-0163)',
    spec: 'pistol+phoenix',
    async run(page) {
      await ctl(page, 'grantGiftMod', 'steel-plate');
      await ctl(page, 'hurtPlayer', 4);
      const c = await hp(page);
      await step(page, GIFT_MS + 500);
      const d = await hp(page);
      return { trace: [c, d], ok: !c.gameOver && seq(d) === '1/3' };
    },
  },
  {
    name: 'steel-plate gift pause shifts expiry (AF-0163)',
    spec: 'pistol',
    async run(page) {
      await ctl(page, 'grantGiftMod', 'steel-plate');
      await step(page, 10_000);
      await tapKey(page, 'p');
      await step(page, 10_000);
      await tapKey(page, 'p');
      await step(page, 15_000);
      const b = await hp(page);
      await step(page, 6000);
      const c = await hp(page);
      return { trace: [b, c], ok: seq(b, c) === '4/4,3/3' && b.tempMod && !c.tempMod };
    },
  },
  {
    name: 'back-to-back grants (AC7)',
    spec: 'pistol',
    async run(page) {
      await ctl(page, 'grantGiftMod', 'glass-cannon');
      const b = await hp(page);
      await ctl(page, 'grantGiftMod', 'glass-cannon');
      const c = await hp(page);
      await ctl(page, 'grantGiftMod', 'steel-plate');
      const d = await hp(page);
      await step(page, GIFT_MS + 500);
      const e = await hp(page);
      return {
        trace: [b, c, d, e],
        ok: seq(b, c, d, e) === '2/2,2/2,4/4,3/3' && c.debt === 1 && d.debt === 0,
      };
    },
  },
  {
    name: 'pause mid-gift restores at the shifted expiry (AC10)',
    spec: 'pistol',
    async run(page) {
      await ctl(page, 'grantGiftMod', 'glass-cannon');
      await step(page, 10_000);
      await tapKey(page, 'p');
      await step(page, 10_000);
      await tapKey(page, 'p');
      await step(page, 15_000); // 25 s of gift time played: still active
      const b = await hp(page);
      await step(page, 6000); // past the 30 s of play time: expired
      const c = await hp(page);
      return { trace: [b, c], ok: seq(b, c) === '2/2,3/3' && b.tempMod && !c.tempMod };
    },
  },
  {
    name: 'restart mid-gift starts clean (AC8)',
    spec: 'pistol',
    async run(page) {
      await ctl(page, 'grantGiftMod', 'glass-cannon');
      await startRun(page, 'pistol');
      const a = await hp(page);
      return { trace: [a], ok: a.debt === 0 && !a.tempMod && fmt(a) === '3/3' };
    },
  },
];

async function runCase(browser, url, c) {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  try {
    await bootPage(page, url, `seed=${seed}&renderer=headless`);
    await startRun(page, c.spec);
    const r = await c.run(page);
    return { ...r, ok: r.ok && errors.length === 0, errors };
  } finally {
    await context.close();
  }
}

if (!argv.includes('--no-build')) buildGame();
const { url, stop } = await startPreview(port);
const browser = await chromium.launch(chromiumLaunchOptions());
let failed = false;
try {
  for (const c of cases) {
    const r = await runCase(browser, url, c);
    const trace = r.trace.map((s) => `${fmt(s)}${s.tempMod ? ` [${s.tempMod}]` : ''}`).join(' -> ');
    console.log(
      `${r.ok ? 'PASS' : 'FAIL'} ${c.name}: ${trace}${r.errors.length ? ` errors=${r.errors}` : ''}`,
    );
    if (!r.ok) failed = true;
  }
} finally {
  await browser.close();
  stop();
}
process.exit(failed ? 1 : 0);
