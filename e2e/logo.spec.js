import { E2E_QUERY, expect, test, waitForHook, waitSteps } from './fixtures.js';

// AF-0250: the pixel logo replaces the text title on the intro and the main menu
// (menu and game over); with the texture missing both draw the text title.
const DESKTOP = { viewport: { width: 800, height: 600 } };
const MOBILE = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };
const GAME_OVER = {
  gameOver: true,
  score: 1200,
  wave: 7,
  coinsEarned: 40,
  cause: 'projectile:teleporter',
  summary: { kills: 30, bosses: 0, durationMs: 90_000, longestCombo: 5 },
  newAchievements: [],
};

async function open(browser, baseURL, options, { hide = false } = {}) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const messages = [];
  page.on('console', (m) => m.type() === 'error' && messages.push(m.text()));
  page.on('pageerror', (e) => messages.push(String(e)));
  await page.goto(`${baseURL}${E2E_QUERY}&seed=7`);
  await waitForHook(page);
  if (hide) await page.evaluate(() => window.__arena.control.hideTexture('logo'));
  return { context, page, messages };
}

async function show(page, scene, data) {
  await page.evaluate(([s, d]) => window.__arena.control.startScene(s, d), [scene, data]);
  await page.waitForFunction(
    (s) => window.__arena.textLayout().texts.some((t) => t.scene === s),
    scene,
    { timeout: 20_000 },
  );
  await waitSteps(page, 3);
}

const titles = (page) =>
  page.evaluate(
    () => window.__arena.textLayout().texts.filter((t) => t.text === 'ARENA FIGHT').length,
  );

for (const [device, options] of [
  ['desktop', DESKTOP],
  ['touch', MOBILE],
]) {
  test(`${device}: menu and game over show the logo, no text title`, async ({
    browser,
    baseURL,
  }) => {
    const { context, page, messages } = await open(browser, baseURL, options);
    for (const data of [undefined, GAME_OVER]) {
      await show(page, 'MainMenuScene', data);
      const logos = await page.evaluate(() => window.__arena.logos());
      expect(logos).toHaveLength(1);
      const [logo] = logos;
      expect([logo.x, logo.y, logo.w, logo.h]).toEqual([58, 62, 360, 60]);
      expect(logo.tinted).toBe(false);
      expect(await titles(page)).toBe(0);
      if (data) {
        const layout = await page.evaluate(() => window.__arena.textLayout());
        const panels = layout.plates.filter((p) => p.scene === 'MainMenuScene');
        const top = Math.min(...panels.map((p) => p.y));
        expect(top - (logo.y + logo.h)).toBeGreaterThanOrEqual(4);
      }
    }
    expect(messages).toEqual([]);
    await context.close();
  });

  test(`${device}: menu and game over draw the text title when the logo is missing`, async ({
    browser,
    baseURL,
  }) => {
    const { context, page, messages } = await open(browser, baseURL, options, { hide: true });
    for (const data of [undefined, GAME_OVER]) {
      await show(page, 'MainMenuScene', data);
      expect(await page.evaluate(() => window.__arena.logos())).toEqual([]);
      expect(await titles(page)).toBe(1);
    }
    expect(messages).toEqual([]);
    await context.close();
  });
}

test('intro shows the logo, centred and no wider than the old text', async ({
  browser,
  baseURL,
}) => {
  const { context, page, messages } = await open(browser, baseURL, DESKTOP);
  await page.evaluate(() => window.__arena.control.startScene('IntroScene'));
  await page.waitForFunction(() => window.__arena.logos().length === 1, null, {
    timeout: 20_000,
  });
  await waitSteps(page, 60);
  const [logo] = await page.evaluate(() => window.__arena.logos());
  expect(logo.w).toBeLessThanOrEqual(437);
  expect(Math.abs(logo.x + logo.w / 2 - 400)).toBeLessThanOrEqual(1);
  expect(await titles(page)).toBe(0);
  expect(messages).toEqual([]);
  await context.close();
});

test('intro draws the text title when the logo is missing', async ({ browser, baseURL }) => {
  const { context, page, messages } = await open(browser, baseURL, DESKTOP, { hide: true });
  await page.evaluate(() => window.__arena.control.startScene('IntroScene'));
  await page.waitForFunction(
    () => window.__arena.textLayout().texts.some((t) => t.text === 'ARENA FIGHT'),
    null,
    { timeout: 20_000 },
  );
  expect(await page.evaluate(() => window.__arena.logos())).toEqual([]);
  expect(messages).toEqual([]);
  await context.close();
});
