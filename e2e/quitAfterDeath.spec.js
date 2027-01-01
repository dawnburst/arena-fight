import { expect, pressKey, test } from './fixtures.js';

// AF-0277: Phaser keeps a scene's previous data on a bare scene.start(key), so
// quitting to the menu after a death re-showed the old death plate and RETRY.

const menuTexts = (game) =>
  game.page.evaluate(() => {
    const l = window.__arena.textLayout();
    return (l.texts || l).map((t) => t.text);
  });

async function die(game, startWave = 1) {
  await game.page.evaluate((w) => window.__arena.control.startRun({ startWave: w }), startWave);
  await game.waitForScene('GameScene');
  await game.page.evaluate(() => {
    const c = window.__arena.control;
    c.clearEnemies();
    c.setPlayerHp(1);
    c.hurtPlayer(1);
  });
  await game.page.waitForFunction(
    () => window.__arena.activeSceneKeys.includes('MainMenuScene'),
    null,
    { timeout: 15_000 },
  );
  await game.page.waitForTimeout(800);
  const t = await menuTexts(game);
  expect(t).toContain('RETRY');
  expect(t).toContain('GAME OVER');
}

async function expectPlainMenu(game) {
  await game.page.waitForTimeout(800);
  const t = await menuTexts(game);
  expect(t).toContain('BEST');
  expect(t).toContain('START');
  expect(t).not.toContain('RETRY');
  expect(t).not.toContain('GAME OVER');
  expect(t.some((s) => /Wallet saved|Killed by|run ended|^Score/.test(s))).toBe(false);
}

async function quitFromPause(game) {
  await pressKey(game.page, 'p');
  await game.page.waitForFunction(() => window.__arena.control.probePause().paused === true);
  for (let i = 0; i < 3; i++) await pressKey(game.page, 'ArrowDown');
  await pressKey(game.page, 'Enter');
  await game.waitForScene('MainMenuScene');
}

test.describe('quit to menu after a death', () => {
  test('A: death, RETRY, pause, QUIT shows BEST and START', async ({ game }) => {
    test.setTimeout(90_000);
    await die(game);
    await pressKey(game.page, 'Enter'); // RETRY
    await game.waitForScene('GameScene');
    await quitFromPause(game);
    await expectPlainMenu(game);
    // A Settings round trip still shows START, not an older plate.
    await pressKey(game.page, 'o');
    await game.waitForScene('SettingsScene');
    await game.page.waitForTimeout(400);
    await pressKey(game.page, 'Escape');
    await game.waitForScene('MainMenuScene');
    await expectPlainMenu(game);
  });

  test('B: death, Tutorial, quit shows BEST and START', async ({ game }) => {
    test.setTimeout(90_000);
    await die(game);
    await pressKey(game.page, 't');
    await game.waitForScene('GameScene');
    await game.page.waitForTimeout(500);
    const before = await game.save();
    await pressKey(game.page, 'p');
    await game.waitForScene('MainMenuScene');
    await expectPlainMenu(game);
    expect((await game.save()).stats).toEqual(before.stats);
  });

  test('RESTART RUN still replays the same start wave', async ({ game }) => {
    test.setTimeout(60_000);
    await game.page.evaluate(() => window.__arena.control.startRun({ startWave: 4 }));
    await game.waitForScene('GameScene');
    await game.page.waitForFunction(() => window.__arena.state?.wave === 4);
    await pressKey(game.page, 'p');
    await game.page.waitForFunction(() => window.__arena.control.probePause().paused === true);
    await pressKey(game.page, 'ArrowDown');
    await pressKey(game.page, 'Enter');
    await game.page.waitForFunction(
      () => window.__arena.control.probePause()?.paused === false && window.__arena.state?.wave,
    );
    expect((await game.state()).wave).toBe(4);
  });

  test('a real quit records the run once and adds no coins twice', async ({ game }) => {
    test.setTimeout(60_000);
    await game.page.evaluate(() => {
      window.__arena.control.startRun({ startWave: 1 });
    });
    await game.waitForScene('GameScene');
    await game.page.evaluate(() => window.__arena.control.addCoins(25));
    const before = await game.save();
    await quitFromPause(game);
    await expectPlainMenu(game);
    const after = await game.save();
    expect(after.stats.runsPlayed).toBe((before.stats.runsPlayed || 0) + 1);
    expect(after.wallet).toBe(before.wallet);
  });
});
