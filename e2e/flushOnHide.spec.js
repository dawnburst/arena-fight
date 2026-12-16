import { expect, test, waitForHook } from './fixtures.js';

// AF-0073: an unclean exit (reload / tab discard) mid-run must keep the run's
// stats and achievements once the page was hidden.
test('hiding the page mid-run flushes progress that survives a reload', async ({ game }) => {
  test.setTimeout(60_000);
  const { page } = game;

  await game.startMenu();
  await page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
  await game.waitForScene('GameScene');
  await game.waitForState(() => window.__arena.state?.wave >= 1);
  await page.evaluate(() => {
    window.__arena.control.jumpToWave(13);
    window.__arena.control.creditBossKill();
  });

  // Simulate the tab being hidden (what a real tab switch / app background does).
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });

  await page.reload();
  await waitForHook(page);

  const save = await game.save();
  expect(save.stats.bestWave).toBeGreaterThanOrEqual(10);
  expect(save.stats.bossesDefeated).toBeGreaterThanOrEqual(1);
  expect(save.stats.runsPlayed).toBe(1);
  expect(save.achievements).toContain('boss-hunter-1');
});
