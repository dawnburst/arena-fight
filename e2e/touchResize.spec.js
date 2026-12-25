import { E2E_QUERY, expect, test } from './fixtures.js';

// AF-0048: on touch devices the FIT canvas must follow the *current* window
// after a resize (Phaser's ScaleManager used a stale parent size).
const MOBILE = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };
const SIZES = [
  [700, 500],
  [1024, 768],
  [640, 360],
  [932, 430],
];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Mirrors mobileGameSize (height 600, width clamped 600..1400) + Scale.FIT.
function expectedFit(winW, winH) {
  const gw = Math.min(1400, Math.max(600, Math.round(600 * (winW / winH))));
  const k = Math.min(winW / gw, winH / 600);
  return { width: gw * k, height: 600 * k };
}

async function bootMobile(browser, baseURL) {
  const context = await browser.newContext(MOBILE);
  const page = await context.newPage();
  await page.goto(`${baseURL}${E2E_QUERY}&seed=7`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.__arena?.activeSceneKeys?.length > 0, null, {
    timeout: 30_000,
  });
  await wait(1000);
  return { context, page };
}

async function check(page, w, h) {
  const info = await page.evaluate(() => window.__arena.viewportInfo());
  const exp = expectedFit(w, h);
  expect(
    Math.abs(info.rect.width - exp.width),
    `${w}x${h} canvas width ${info.rect.width}`,
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs(info.rect.height - exp.height),
    `${w}x${h} canvas height ${info.rect.height}`,
  ).toBeLessThanOrEqual(1);
  expect(info.rect.width).toBeLessThanOrEqual(w + 1);
  expect(info.rect.height).toBeLessThanOrEqual(h + 1);
  return info;
}

for (const withOrientation of [false, true]) {
  for (const scene of ['menu', 'game']) {
    test(`touch canvas follows resizes (${scene}${withOrientation ? ', orientationchange' : ''})`, async ({
      browser,
      baseURL,
    }) => {
      const { context, page } = await bootMobile(browser, baseURL);
      if (scene === 'game') {
        await page.evaluate(() => window.__arena.control.startRun({}));
        await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('GameScene'));
        await wait(500);
      } else {
        await page.evaluate(() => window.__arena.control.startScene('MainMenuScene'));
        await wait(500);
      }
      const boot = await page.evaluate(() => window.__arena.viewportInfo());
      if (scene === 'game')
        expect(boot.hudScale).toBe(Math.min(1.6, Math.max(1, 600 / boot.displayHeight)));

      for (const [w, h] of SIZES) {
        const before = await page.evaluate(() => window.__arena.resizeCount);
        await page.setViewportSize({ width: w, height: h });
        if (withOrientation) {
          await page.evaluate(() => {
            window.dispatchEvent(new Event('orientationchange'));
            screen.orientation?.dispatchEvent?.(new Event('change'));
          });
        }
        await wait(450);
        const info = await check(page, w, h);
        const after = await page.evaluate(() => window.__arena.resizeCount);
        // A plain resize emits at most one RESIZE. Phaser's own orientationchange
        // listener also calls refresh() itself, so that variant allows that one extra.
        expect(after - before, `RESIZE events for ${w}x${h}`).toBeLessThanOrEqual(
          withOrientation ? 2 : 1,
        );
        if (scene === 'game') {
          const hud = Math.min(1.6, Math.max(1, 600 / Math.round(info.displayHeight)));
          expect(Math.abs(info.hudScale - hud)).toBeLessThan(0.01);
          if (w === 700) expect(Math.abs(info.hudScale - 1.2)).toBeLessThan(0.01);
        }
      }
      await context.close();
    });
  }
}
