import { E2E_QUERY, expect, pressKey, test, waitForHook } from './fixtures.js';

// AF-0303: each Settings background card responds over its whole drawn area,
// not around its top-left corner (the hit rectangle ignored the Container's
// half-size display origin).
const DESKTOP = { viewport: { width: 800, height: 600 } };
const TOUCH = { viewport: { width: 800, height: 600 }, isMobile: true, hasTouch: true };

const MEADOW = [153, 245];
const TRAINING = [400, 250];
const MOSS = [650, 250];

const bg = (page) => page.evaluate(() => window.__arena.save.settings.backgroundId);

async function openSettings(page) {
  await page.goto(E2E_QUERY);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await waitForHook(page);
  await page.locator('#game canvas').click();
  await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('MainMenuScene'));
  await pressKey(page, 'o');
  await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('SettingsScene'));
}

async function box(page) {
  return page.locator('#game canvas').boundingBox();
}

for (const [name, options, act] of [
  [
    'mouse',
    DESKTOP,
    async (page, [x, y]) => {
      const b = await box(page);
      await page.mouse.click(b.x + x, b.y + y);
    },
  ],
  [
    'touch',
    TOUCH,
    async (page, [x, y]) => {
      const b = await box(page);
      await page.touchscreen.tap(b.x + x, b.y + y);
    },
  ],
]) {
  test.describe(`settings background cards (${name})`, () => {
    test.use(options);

    test('the centre of each card applies it', async ({ page }) => {
      await openSettings(page);
      await act(page, TRAINING);
      expect(await bg(page)).toBe('training-field');
      await act(page, MOSS);
      expect(await bg(page)).toBe('moss-ruins');
      await act(page, MEADOW);
      expect(await bg(page)).toBe('meadow');
    });

    test('the right edge of a card selects that card, not its right neighbour', async ({
      page,
    }) => {
      await openSettings(page);
      await act(page, MOSS);
      expect(await bg(page)).toBe('moss-ruins');
      await act(page, [260, 250]);
      expect(await bg(page)).toBe('meadow');
      await act(page, [510, 250]);
      expect(await bg(page)).toBe('training-field');
      await act(page, [740, 340]);
      expect(await bg(page)).toBe('moss-ruins');
    });

    test('points outside every card apply nothing', async ({ page }) => {
      await openSettings(page);
      await act(page, TRAINING);
      expect(await bg(page)).toBe('training-field');
      await act(page, [400, 87]);
      await act(page, [275, 250]); // gap between Meadow and Training Field
      await act(page, [400, 385]); // below the cards
      expect(await bg(page)).toBe('training-field');
    });
  });
}
