import { E2E_QUERY, expect, test } from './fixtures.js';

// AF-0195: touch aim crosshair. Placed at player + (cos, sin) * distance,
// follows the aim stick, fades out and is gone after release, hidden while paused
// and after death; desktop has none.
const MOBILE = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const state = (page) => page.evaluate(() => window.__arena.state);

async function bootRun(browser, baseURL) {
  const context = await browser.newContext(MOBILE);
  const page = await context.newPage();
  await page.goto(`${baseURL}${E2E_QUERY}&seed=7`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.__arena?.ready === true, null, { timeout: 30_000 });
  await page.evaluate(() => window.__arena.control.startRun({}));
  await page.waitForFunction(() => window.__arena.state?.hasTouchControls === true);
  await page.evaluate(() => window.__arena.control.clearEnemies());
  await wait(400);
  return { context, page };
}

const touch = (cdp, type, points) =>
  cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map(([x, y, id]) => ({ x, y, id })),
  });

test('crosshair follows the aim, fades on release, hides on pause and death', async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await bootRun(browser, baseURL);
  const cdp = await context.newCDPSession(page);
  const rect = await page.evaluate(() =>
    document.querySelector('canvas').getBoundingClientRect().toJSON(),
  );
  const x = rect.x + rect.width * 0.7;
  const y = rect.y + rect.height * 0.5;
  await page.evaluate(() => window.__arena.control.placePlayer(400, 300));

  await touch(cdp, 'touchStart', [[x, y, 1]]);
  await touch(cdp, 'touchMove', [[x + 40, y, 1]]); // aim ~0 rad
  await wait(500);
  let s = await state(page);
  expect(s.aimReticle.visible).toBe(true);
  expect(s.aimReticle.alpha).toBeGreaterThan(0.3);
  expect(s.aimReticle.alpha).toBeLessThanOrEqual(0.6); // soft, see-through
  expect(Math.abs(s.aimReticle.x - (s.player.x + 160 * Math.cos(s.touchAim)))).toBeLessThan(2);
  expect(Math.abs(s.aimReticle.y - (s.player.y + 160 * Math.sin(s.touchAim)))).toBeLessThan(2);

  await touch(cdp, 'touchMove', [[x, y - 40, 1]]); // aim up
  await wait(300);
  const up = await state(page);
  expect(up.touchAim).toBeLessThan(-1);
  expect(Math.abs(up.aimReticle.y - (up.player.y + 160 * Math.sin(up.touchAim)))).toBeLessThan(2);
  expect(up.aimReticle.y).toBeLessThan(s.aimReticle.y - 50);

  await touch(cdp, 'touchEnd', []);
  await wait(800); // fadeOutMs is well under this
  s = await state(page);
  expect(s.touchAim).toBeNull();
  expect(s.aimReticle.visible).toBe(false); // released: cross and line are gone
  expect(s.aimReticle.alpha).toBe(0);

  await touch(cdp, 'touchStart', [[x, y, 2]]);
  await touch(cdp, 'touchMove', [[x + 40, y, 2]]);
  await wait(200);
  await page.evaluate(() => window.__arena.control.togglePause());
  await wait(100);
  expect((await state(page)).aimReticle.visible).toBe(false);
  await page.evaluate(() => window.__arena.control.togglePause());
  await touch(cdp, 'touchEnd', []);
  await touch(cdp, 'touchStart', [[x, y, 3]]);
  await touch(cdp, 'touchMove', [[x + 40, y, 3]]);
  await wait(300);
  expect((await state(page)).aimReticle.visible).toBe(true);
  await touch(cdp, 'touchEnd', []);
  await wait(500);

  await page.evaluate(() => {
    const c = window.__arena.control;
    c.setPlayerHp(1);
    c.hurtPlayer(1);
  });
  await wait(100);
  const dead = await state(page);
  expect(dead.aimReticle.visible).toBe(false);
  await context.close();
});

test('crosshair is about 32 CSS px across on the phone', async ({ browser, baseURL }) => {
  const { context, page } = await bootRun(browser, baseURL);
  const info = await page.evaluate(() => window.__arena.viewportInfo());
  const size = (await state(page)).aimReticle.size;
  const css = size * (info.rect.height / 600);
  expect(css).toBeGreaterThanOrEqual(28);
  expect(css).toBeLessThanOrEqual(36);
  await context.close();
});

test('desktop has no crosshair object', async ({ game }) => {
  await game.page.evaluate(() => window.__arena.control.startRun({}));
  await game.waitForScene('GameScene');
  const s = await game.page.evaluate(() => window.__arena.state);
  expect(s.aimReticle).toBeNull();
});
