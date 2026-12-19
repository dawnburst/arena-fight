import { expect, test } from './fixtures.js';

// AF-0172: the touch MENU button (control.togglePause calls the same function)
// must not pause the game during the 400 ms death delay, which froze the
// transition to the game-over screen under a PAUSED overlay.

const keys = (game) => game.page.evaluate(() => window.__arena.activeSceneKeys);
const probe = (game) => game.page.evaluate(() => window.__arena.control.probePause());

async function startRun(game) {
  await game.page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
  await game.waitForScene('GameScene');
  await game.page.evaluate(() => window.__arena.control.clearEnemies());
}

test.describe('pause after death', () => {
  test('MENU tap during the death delay does not freeze the game-over transition', async ({
    game,
  }) => {
    test.setTimeout(60_000);
    await startRun(game);
    await game.page.evaluate(() => {
      const c = window.__arena.control;
      c.setPlayerHp(1);
      c.hurtPlayer(1);
      c.togglePause();
    });
    const seen = [];
    const deadline = Date.now() + 1500;
    while (Date.now() < deadline) {
      const p = await probe(game);
      if (p) seen.push(p.paused);
      if ((await keys(game)).includes('MainMenuScene')) break;
      await game.page.waitForTimeout(50);
    }
    expect(seen.every((v) => v === false)).toBe(true);
    // Under load the scene switch can lag the 400 ms delay; wait for it rather
    // than reading the keys mid-transition.
    await game.page.waitForFunction(
      () => window.__arena.activeSceneKeys.includes('MainMenuScene'),
      null,
      { timeout: 5_000 },
    );
    const active = await keys(game);
    expect(active).toContain('MainMenuScene');
    expect(active).not.toContain('GameScene');
  });

  test('a live pause still opens and resumes', async ({ game }) => {
    test.setTimeout(60_000);
    await startRun(game);
    await game.page.evaluate(() => window.__arena.control.togglePause());
    expect((await probe(game)).paused).toBe(true);
    await game.page.evaluate(() => window.__arena.control.togglePause());
    expect((await probe(game)).paused).toBe(false);
  });
});
