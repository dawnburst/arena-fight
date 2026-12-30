import { expect, RENDERER_PARAM, test, waitForHook } from './fixtures.js';

const SAVE_KEY = 'arenaFight.save.v1';
const NOTICE = /Save from a newer version/;

// AF-0050: a save from a newer build is never overwritten, even after a game
// over, and the main menu says so.
test.describe('read-only (newer-version) save', () => {
  test('stored bytes survive a game over and the menu shows the notice', async ({ page }) => {
    const raw = JSON.stringify({ version: 7, wallet: 54321, futureField: { a: 1 } });
    await page.addInitScript(
      ({ key, value }) => {
        if (!sessionStorage.getItem('seeded')) {
          localStorage.setItem(key, value);
          sessionStorage.setItem('seeded', '1');
        }
      },
      { key: SAVE_KEY, value: raw },
    );
    await page.goto(`?e2e=1${RENDERER_PARAM}`);
    await waitForHook(page);
    await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('IntroScene'));
    await page.locator('#game canvas').click();
    await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('MainMenuScene'));

    const menuTexts = await page.evaluate(() =>
      window.__arena.textLayout().texts.map((t) => t.text),
    );
    expect(menuTexts.some((t) => NOTICE.test(t))).toBe(true);

    // Play to a game over.
    await page.evaluate(() => window.__arena.control.startRun());
    await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('GameScene'));
    await page.evaluate(() => window.__arena.control.hurtPlayer(9999));
    await page.waitForFunction(
      () => window.__arena.activeSceneKeys.includes('MainMenuScene'),
      null,
      { timeout: 30_000 },
    );

    expect(await page.evaluate((k) => localStorage.getItem(k), SAVE_KEY)).toBe(raw);
    // The session itself still recorded the run in memory.
    expect((await page.evaluate(() => window.__arena.save)).stats.runsPlayed).toBe(1);
  });

  test('a normal save shows no notice', async ({ game }) => {
    await game.startMenu();
    const texts = await game.page.evaluate(() =>
      window.__arena.textLayout().texts.map((t) => t.text),
    );
    expect(texts.some((t) => NOTICE.test(t))).toBe(false);
  });
});
