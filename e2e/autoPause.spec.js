import { expect, test } from './fixtures.js';

// AF-0279: on desktop, hiding the page (another tab, minimised) opens the pause menu,
// as touch mode already does. A window blur that leaves the page visible does not.
// Phaser tells the game about a hidden page from `document.hidden` on the page's
// `visibilitychange` event, so the specs set that and dispatch the event. With `sleep`
// they also stop the animation-frame loop, as a browser does for a hidden tab, so
// `time.now` jumps when the page returns.

const FRAME_MS = 34; // one frame at the 30 fps the e2e runs at

const setHidden = (page, hidden, sleep = false) =>
  page.evaluate(
    ({ hidden, sleep }) => {
      Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
      Object.defineProperty(document, 'visibilityState', {
        value: hidden ? 'hidden' : 'visible',
        configurable: true,
      });
      const c = window.__arena.control;
      document.dispatchEvent(new Event('visibilitychange'));
      if (sleep) {
        if (hidden) c.sleepLoop();
        else c.wakeLoop();
      }
    },
    { hidden, sleep },
  );

const probe = (game) => game.page.evaluate(() => window.__arena.control.probePause());
const music = (game) => game.page.evaluate(() => window.__arena.control.musicStatus());

async function startRun(game, startWave = 1) {
  await game.startMenu();
  await game.page.evaluate((w) => window.__arena.control.startRun({ startWave: w }), startWave);
  await game.waitForScene('GameScene');
  await game.waitForState(() => window.__arena.state?.player);
  await game.page.evaluate(() => {
    window.__arena.control.holdSpawns();
    window.__arena.control.clearEnemies();
  });
}

test.describe('desktop autopause when the page is hidden', () => {
  test('a hidden page opens the pause menu in a run; returning leaves it open', async ({
    game,
  }) => {
    test.setTimeout(60_000);
    await startRun(game);
    expect((await probe(game)).paused).toBe(false);
    await setHidden(game.page, true);
    expect((await probe(game)).paused).toBe(true);
    await setHidden(game.page, false);
    expect((await probe(game)).paused).toBe(true);
    await game.page.evaluate(() => window.__arena.control.togglePause());
    const p = await probe(game);
    expect(p.paused).toBe(false);
    expect(p.timePaused).toBe(false);
  });

  test('shield, gift and combo keep their time across a 5 s hidden spell', async ({ game }) => {
    test.setTimeout(60_000);
    await startRun(game);
    const before = await game.page.evaluate(() => {
      const c = window.__arena.control;
      c.grantShield(false);
      c.grantGiftMod('stride');
      c.spawnFoe('Swarmer', 300, 150);
      c.killFoes();
      const s = window.__arena.state;
      return {
        shield: s.player.shield.msLeft,
        gift: s.player.tempModMsLeft,
        combo: s.comboMsLeft,
        combos: s.combo,
      };
    });
    expect(before.shield).toBeGreaterThan(0);
    expect(before.gift).toBeGreaterThan(0);
    expect(before.combos).toBeGreaterThan(1);
    await setHidden(game.page, true, true);
    await game.page.waitForTimeout(5000);
    await setHidden(game.page, false, true);
    expect((await probe(game)).paused).toBe(true);
    // Resume and read in one tick: no frame runs between the two.
    const after = await game.page.evaluate(() => {
      window.__arena.control.togglePause();
      const s = window.__arena.state;
      return {
        shield: s.player.shield.msLeft,
        gift: s.player.tempModMsLeft,
        combo: s.comboMsLeft,
        combos: s.combo,
      };
    });
    expect(after.combos).toBe(before.combos);
    expect(Math.abs(after.shield - before.shield)).toBeLessThanOrEqual(FRAME_MS);
    expect(Math.abs(after.gift - before.gift)).toBeLessThanOrEqual(FRAME_MS);
    expect(Math.abs(after.combo - before.combo)).toBeLessThanOrEqual(FRAME_MS);
  });

  test('music plays again after returning and resuming', async ({ game }) => {
    test.setTimeout(60_000);
    await startRun(game);
    await game.waitForState(() => window.__arena.control.musicStatus()?.audible);
    await setHidden(game.page, true, true);
    await game.page.waitForTimeout(1500);
    await setHidden(game.page, false, true);
    await game.page.evaluate(() => window.__arena.control.togglePause());
    await game.page.waitForTimeout(500);
    expect((await music(game)).audible).toBe(true);
  });

  test('a boss entrance pauses on hide and keeps the boss music after resume', async ({ game }) => {
    test.setTimeout(60_000);
    await game.startMenu();
    await game.page.evaluate(() => window.__arena.control.startRun({ startWave: 10 }));
    await game.waitForScene('GameScene');
    await game.waitForState(() => window.__arena.control.musicStatus()?.bossMode);
    await setHidden(game.page, true, true);
    expect((await probe(game)).paused).toBe(true);
    await game.page.waitForTimeout(1000);
    await setHidden(game.page, false, true);
    await game.page.evaluate(() => window.__arena.control.togglePause());
    await game.page.waitForTimeout(500);
    const m = await music(game);
    expect(m.bossMode).toBe(true);
    expect(m.audible).toBe(true);
    expect((await probe(game)).paused).toBe(false);
  });

  test('an already paused game stays paused and keeps its freeze start', async ({ game }) => {
    test.setTimeout(60_000);
    await startRun(game);
    const before = await game.page.evaluate(() => {
      const c = window.__arena.control;
      c.grantShield(false);
      c.togglePause();
      return window.__arena.state.player.shield.msLeft;
    });
    await game.page.waitForTimeout(500);
    await setHidden(game.page, true, true);
    await game.page.waitForTimeout(1000);
    await setHidden(game.page, false, true);
    expect((await probe(game)).paused).toBe(true);
    const after = await game.page.evaluate(() => {
      window.__arena.control.togglePause();
      return window.__arena.state.player.shield.msLeft;
    });
    expect(Math.abs(after - before)).toBeLessThanOrEqual(FRAME_MS * 2);
  });

  test('game over is not paused by a hidden page', async ({ game }) => {
    test.setTimeout(60_000);
    await startRun(game);
    await game.page.evaluate(() => {
      const c = window.__arena.control;
      c.setPlayerHp(1);
      c.hurtPlayer(1);
    });
    await setHidden(game.page, true);
    expect((await probe(game))?.paused ?? false).toBe(false);
    await setHidden(game.page, false);
    await game.page.waitForFunction(
      () => window.__arena.activeSceneKeys.includes('MainMenuScene'),
      null,
      { timeout: 10_000 },
    );
  });

  test('the Monsters demo is not paused by a hidden page', async ({ game }) => {
    test.setTimeout(60_000);
    await game.startMenu();
    await game.page.evaluate(() =>
      window.__arena.control.startScene('GameScene', {
        demo: true,
        demoEnemyId: 'swarmer',
        returnScene: 'MonstersScene',
        returnData: {},
      }),
    );
    await game.waitForScene('GameScene');
    await game.page.waitForTimeout(500);
    await setHidden(game.page, true);
    expect((await probe(game)).paused).toBe(false);
    await setHidden(game.page, false);
  });

  test('the tutorial is not paused by a hidden page', async ({ game }) => {
    test.setTimeout(60_000);
    await game.startMenu();
    await game.page.evaluate(() =>
      window.__arena.control.startScene('GameScene', { tutorial: true }),
    );
    await game.waitForScene('GameScene');
    await game.page.waitForTimeout(500);
    await setHidden(game.page, true);
    expect((await probe(game)).paused).toBe(false);
    await setHidden(game.page, false);
  });

  test('a window blur while the page stays visible does not pause', async ({ game }) => {
    test.setTimeout(60_000);
    await startRun(game);
    await game.page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await game.page.waitForTimeout(500);
    expect((await probe(game)).paused).toBe(false);
    await game.page.evaluate(() => window.dispatchEvent(new Event('focus')));
    expect((await probe(game)).paused).toBe(false);
  });
});
