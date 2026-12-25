import { findLayoutIssues } from '../scripts/play/lib/issues.mjs';
import { E2E_QUERY, expect, pressKey, test, waitForHook } from './fixtures.js';

// AF-0232: where the browser has no element fullscreen (every iPhone browser) the
// Settings row, the F key and the first-tap auto-enter are gone. Elsewhere they stay.

const KEY = 'arenaFight.save.v1';
const TOUCH = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 800, height: 600 } };
// Set to a directory to also save screenshots of the Settings scene.
const SHOTS = process.env.AF_SHOTS_DIR;

// Runs before the game loads: fullscreen flags forced, and every request counted.
async function stubFullscreen(page, supported) {
  await page.addInitScript((on) => {
    Object.defineProperty(document, 'fullscreenEnabled', { value: on, configurable: true });
    Object.defineProperty(document, 'webkitFullscreenEnabled', { value: on, configurable: true });
    window.__fsRequests = 0;
    const real = Element.prototype.requestFullscreen;
    Element.prototype.requestFullscreen = function (...args) {
      window.__fsRequests++;
      return real ? real.apply(this, args) : Promise.resolve();
    };
  }, supported);
}

async function boot(browser, baseURL, options, supported) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await stubFullscreen(page, supported);
  await page.goto(`${baseURL}${E2E_QUERY}`);
  await page.evaluate((key) => localStorage.removeItem(key), KEY);
  await page.reload();
  await waitForHook(page);
  return { context, page };
}

async function openSettings(page) {
  await page.evaluate(() => window.__arena.control.startScene('SettingsScene'));
  await page.waitForFunction(() =>
    window.__arena.textLayout().texts.some((t) => t.text === 'QUALITY'),
  );
}
const layout = (page) => page.evaluate(() => window.__arena.textLayout());
const hasText = (l, re) => l.texts.some((t) => re.test(t.text));
const shot = (page, name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : null);

for (const [name, options] of [
  ['desktop', DESKTOP],
  ['touch', TOUCH],
  ['touch-480x320', { ...TOUCH, viewport: { width: 480, height: 320 } }],
  ['desktop-600x450', { viewport: { width: 600, height: 450 } }],
]) {
  test(`unsupported (${name}): Settings has no fullscreen row and F does nothing`, async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await boot(browser, baseURL, options, false);
    try {
      await openSettings(page);
      const l = await layout(page);
      expect(hasText(l, /fullscreen/i)).toBe(false);
      expect(findLayoutIssues(l, `settings-${name}`)).toEqual([]);
      await shot(page, `settings-unsupported-${name}`);

      const before = JSON.stringify(await page.evaluate(() => window.__arena.save));
      await pressKey(page, 'f');
      expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
      expect(await page.evaluate(() => window.__fsRequests)).toBe(0);
      expect(JSON.stringify(await page.evaluate(() => window.__arena.save))).toBe(before);
    } finally {
      await context.close();
    }
  });
}

test('unsupported: the first Intro tap does not request fullscreen', async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await boot(browser, baseURL, TOUCH, false);
  try {
    // Make the preference explicit, as a player who chose On on another device.
    await page.evaluate((key) => {
      const save = window.__arena.save;
      save.settings.fullscreen = true;
      localStorage.setItem(key, JSON.stringify(save));
    }, KEY);
    await page.reload();
    await waitForHook(page);
    await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('IntroScene'));
    await page.locator('#game canvas').click();
    await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('MainMenuScene'));
    expect(await page.evaluate(() => window.__fsRequests)).toBe(0);
    expect((await page.evaluate(() => window.__arena.save)).settings.fullscreen).toBe(true);
  } finally {
    await context.close();
  }
});

for (const [name, options] of [
  ['desktop', DESKTOP],
  ['touch', TOUCH],
]) {
  test(`supported (${name}): Settings keeps the fullscreen row`, async ({ browser, baseURL }) => {
    const { context, page } = await boot(browser, baseURL, options, true);
    try {
      await openSettings(page);
      const l = await layout(page);
      expect(hasText(l, /^FULLSCREEN$/)).toBe(true);
      expect(findLayoutIssues(l, `settings-${name}`)).toEqual([]);
      await shot(page, `settings-supported-${name}`);
      if (name === 'desktop') {
        await pressKey(page, 'f');
        expect((await page.evaluate(() => window.__arena.save)).settings.fullscreen).toBe(true);
        expect(await page.evaluate(() => window.__fsRequests)).toBe(1);
      }
    } finally {
      await context.close();
    }
  });
}
