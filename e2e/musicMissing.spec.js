import { expect, test, waitForHook } from './fixtures.js';

// AF-0055: a failed music download must silence the game, not blank the boot.
// Only `pageerror` (uncaught exceptions) is asserted: the aborted request itself
// also logs a console error, which is expected.
async function bootWithBlocked(page, game, file) {
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  await page.route(`**/${file}`, (r) => r.abort());
  await page.reload();
  await waitForHook(page);
  await game.startMenu();
  return pageErrors;
}

test.describe('missing music file', () => {
  test('blocked normal track: reaches the menu and a run starts', async ({ page, game }) => {
    const pageErrors = await bootWithBlocked(page, game, 'retro_game_music.mp3');
    await page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
    await game.waitForScene('GameScene');
    await game.waitForState(() => window.__arena.state?.player);
    expect(pageErrors).toEqual([]);
  });

  test('blocked boss track: boss spawns and ends cleanly', async ({ page, game }) => {
    test.setTimeout(60_000);
    const pageErrors = await bootWithBlocked(page, game, 'boss_battle_music.mp3');
    await page.evaluate(() => window.__arena.control.startRun({ startWave: 10 }));
    await game.waitForScene('GameScene');
    await game.waitForState(() => window.__arena.state?.boss);
    await page.evaluate(() => window.__arena.control.jumpToWave(11));
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => !!window.__arena.state.boss)).toBe(false);
    expect(pageErrors).toEqual([]);
  });
});
