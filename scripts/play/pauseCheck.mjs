#!/usr/bin/env node
// Pause-keeps-buffs check (backlog AF-0070, docs/autodev/DESIGN.md §5.7).
//
//   node scripts/play/pauseCheck.mjs [--seeds 21-24] [--port 4312] [--no-build]
//
// Plays the fighter bot under the fake clock until a gift buff and a shield are
// active, presses the real P key, lets 10 s pass, resumes, and asserts the
// remaining time is unchanged (±0.3 s for the gift HUD, ±300 ms for the shield)
// and that the gift still expires after its remaining time. AF-0080 adds a combo
// leg: with combo >= x5 and >= 0.5 s of window left it pauses for 2, 5 and 30 s
// and asserts the combo and its remaining window (state.comboMsLeft) are
// unchanged (±100 ms) on resume. Exits 1 on failure.

import { chromium } from '@playwright/test';
import { chromiumLaunchOptions } from '../lib/browserLaunch.mjs';
import { installHarnessRuntime } from './lib/runtime.js';
import { buildGame, startPreview } from './lib/server.mjs';
import { bootPage, parseLoadout } from './lib/session.mjs';

const argv = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : dflt;
};
const [lo, hi = lo] = String(opt('seeds', '21-24')).split('-').map(Number);
const port = Number(opt('port', 4312));
const PAUSE_MS = 10_000;
const TOL_MS = 300;
const COMBO_TOL_MS = 100;

async function step(page, ms) {
  for (let left = ms; left > 0; left -= 250) await page.clock.runFor(Math.min(250, left));
}

const readState = (page) =>
  page.evaluate(() => {
    const s = window.__arena.state;
    const hud = window.__arena.textLayout().texts.map((t) => t.text);
    return {
      gameOver: s?.gameOver,
      tempMod: s?.player.tempMod,
      shield: s?.player.shield,
      combo: s?.combo,
      comboMsLeft: s?.comboMsLeft,
      giftHud: hud.find((t) => /\d+\.\ds$/.test(t) && !t.startsWith('SHIELD')) || null,
    };
  });

const secs = (text) => (text ? Number(text.match(/(\d+\.\d)s$/)[1]) * 1000 : null);

// Plays until `ready(state)` holds; null if the run ends or 4 game minutes pass.
async function playUntil(page, ready) {
  for (let i = 0; i < 240; i++) {
    await step(page, 1000);
    const st = await readState(page);
    if (st.gameOver) return null;
    if (ready(st)) return st;
  }
  return null;
}

// A bare keyboard.press() lands keydown and keyup in one frame and Phaser can
// miss it; hold the key for a few frames like a player would.
async function tapKey(page, key, settleMs = 150) {
  await page.keyboard.down(key);
  await step(page, 100);
  await page.keyboard.up(key);
  if (settleMs) await step(page, settleMs);
}

async function pauseResume(page, pauseMs = PAUSE_MS) {
  await tapKey(page, 'p');
  const during = await readState(page);
  await step(page, pauseMs);
  const frozen = await readState(page);
  await tapKey(page, 'p', 0); // resumes within a frame or two of the keydown
  const after = await readState(page);
  return { during, frozen, after };
}

async function runSeed(browser, url, seed, kind, pauseMs = PAUSE_MS) {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  try {
    await bootPage(page, url, `seed=${seed}&renderer=headless`);
    await page.evaluate((o) => window.__arena.control.startRun(o), {
      loadout: parseLoadout(kind === 'combo' ? 'beam,plasma+phoenix' : 'pistol'),
      startWave: 1,
    });
    for (let i = 0; i < 400; i++) {
      await page.clock.runFor(50);
      if (await page.evaluate(() => !!window.__arena.state)) break;
    }
    await page.evaluate(installHarnessRuntime, { bot: 'fighter', rendered: false });
    const ready =
      kind === 'combo'
        ? (st) => st.combo >= 5 && st.comboMsLeft >= 1500
        : kind === 'shield'
          ? (st) => st.shield.active && st.shield.msLeft > 4000
          : (st) => st.tempMod && secs(st.giftHud) > 4000;
    const before = await playUntil(page, ready);
    if (!before) return { skipped: true };
    const { during, after } = await pauseResume(page, pauseMs);
    const res = { seed, kind, errors };
    if (kind === 'combo') {
      res.pauseMs = pauseMs;
      res.before = [during.combo, during.comboMsLeft];
      res.after = [after.combo, after.comboMsLeft];
      res.ok =
        after.combo === during.combo &&
        Math.abs(after.comboMsLeft - during.comboMsLeft) <= COMBO_TOL_MS;
    } else if (kind === 'shield') {
      const t0 = during.shield.msLeft; // first frozen frame (the bot plays on until P lands)
      res.before = t0;
      res.during = during.shield.msLeft;
      res.after = after.shield.msLeft;
      res.ok = after.shield.active && Math.abs(after.shield.msLeft - t0) <= TOL_MS;
    } else {
      const t0 = secs(during.giftHud);
      res.before = t0;
      res.after = secs(after.giftHud);
      res.ok = !!after.tempMod && Math.abs(res.after - t0) <= TOL_MS;
      // Expires after the remaining time, not immediately and not with a full duration.
      await step(page, Math.max(0, res.after - 500));
      const late = await readState(page);
      await step(page, 1000);
      const done = await readState(page);
      res.expiresOnTime = !!late.tempMod && !done.tempMod;
      res.ok = res.ok && res.expiresOnTime;
    }
    res.ok = res.ok && errors.length === 0;
    return res;
  } finally {
    await context.close();
  }
}

if (!argv.includes('--no-build')) buildGame();
const { url, stop } = await startPreview(port);
const browser = await chromium.launch(chromiumLaunchOptions());
let failed = false;
try {
  const legs = [
    ['gift', PAUSE_MS],
    ['shield', PAUSE_MS],
    ['combo', 2000],
    ['combo', 5000],
    ['combo', 30_000],
  ];
  for (const [kind, pauseMs] of legs) {
    let ran = 0;
    for (let seed = lo; seed <= hi; seed++) {
      const r = await runSeed(browser, url, seed, kind, pauseMs);
      if (r.skipped) continue;
      ran++;
      console.log(`${r.ok ? 'PASS' : 'FAIL'} ${kind} seed ${seed}: ${JSON.stringify(r)}`);
      if (!r.ok) failed = true;
    }
    if (!ran) {
      console.log(`FAIL ${kind}: no seed in ${lo}-${hi} produced the setup`);
      failed = true;
    }
  }
} finally {
  await browser.close();
  stop();
}
process.exit(failed ? 1 : 0);
