import { expect, test } from './fixtures.js';

// AF-0135: pausing must freeze tweens along with the clock and physics, so the
// wave banner does not keep fading under the pause overlay.

const probe = (game) => game.page.evaluate(() => window.__arena.control.probePause());
const sleep = (game, ms) => game.page.waitForTimeout(ms);

async function startMidFade(game) {
  await game.page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
  await game.waitForScene('GameScene');
  // Banner holds 600 ms then fades over 1200 ms: wait until it is mid-fade.
  await game.page.waitForFunction(
    () => {
      const p = window.__arena.control.probePause();
      return p && p.bannerAlpha !== null && p.bannerAlpha < 0.8 && p.bannerAlpha > 0.4;
    },
    null,
    { timeout: 15_000, polling: 'raf' },
  );
}

test.describe('pause freezes tweens', () => {
  test('wave banner alpha is frozen across a pause and fades after resume', async ({ game }) => {
    test.setTimeout(60_000);
    await startMidFade(game);
    const a0 = await game.page.evaluate(() => {
      window.__arena.control.togglePause();
      return window.__arena.control.probePause();
    });
    expect(a0.paused).toBe(true);
    expect(a0.tweensPaused).toBe(true);
    await sleep(game, 1800);
    const a1 = await probe(game);
    expect(a1.bannerText).toBe('WAVE 1');
    expect(Math.abs(a1.bannerAlpha - a0.bannerAlpha)).toBeLessThanOrEqual(0.01);

    const r = await game.page.evaluate(() => {
      window.__arena.control.togglePause();
      return window.__arena.control.probePause();
    });
    expect(r.tweensPaused).toBe(false);
    expect(r.bannerText).toBe('WAVE 1');
    expect(Math.abs(r.bannerAlpha - a0.bannerAlpha)).toBeLessThanOrEqual(0.05);
    await game.waitForState(() => window.__arena.control.probePause().bannerText === null);
  });

  // Skips under the production preview (cheats are DEV-only); it only runs when
  // the page is served by `vite dev`. Unit coverage: test/pauseTweens.test.js.
  test('cheat prompt (dev builds only) respects the pause state', async ({ game }) => {
    test.setTimeout(60_000);
    await startMidFade(game);
    const opened = await game.page.evaluate(() => window.__arena.control.openCheat());
    test.skip(!opened, 'cheats are DEV-only; covered by the dev-server probe');
    const open = await probe(game);
    expect(open.tweensPaused).toBe(true);
    await game.page.evaluate(() => window.__arena.control.closeCheat());
    expect((await probe(game)).tweensPaused).toBe(false);

    // Opened from the pause menu: closing returns to a fully paused state.
    await game.page.evaluate(() => window.__arena.control.togglePause());
    const p0 = await probe(game);
    await game.page.evaluate(() => window.__arena.control.openCheat());
    await game.page.evaluate(() => window.__arena.control.closeCheat());
    await sleep(game, 1500);
    const p1 = await probe(game);
    expect(p1.paused).toBe(true);
    expect(p1.timePaused).toBe(true);
    expect(p1.tweensPaused).toBe(true);
    expect(Math.abs(p1.bannerAlpha - p0.bannerAlpha)).toBeLessThanOrEqual(0.01);
  });

  test('restarting from pause starts the new run with tweens running', async ({ game }) => {
    test.setTimeout(60_000);
    await startMidFade(game);
    await game.page.evaluate(() => window.__arena.control.togglePause());
    await game.page.evaluate(() =>
      window.__arena.control.startScene('GameScene', { startWave: 1 }),
    );
    // The old run is paused and shows WAVE 1 too, so wait for the unpaused new run.
    await game.waitForState(() => {
      const p = window.__arena.control.probePause();
      return p?.paused === false && p.bannerText === 'WAVE 1';
    });
    const p = await probe(game);
    expect(p.tweensPaused).toBe(false);
    await game.waitForState(() => window.__arena.control.probePause().bannerText === null);
  });
});
