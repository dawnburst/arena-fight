import { expect, RENDERER_PARAM, test } from './fixtures.js';

// AF-0272: the touch DASH disc dims while the dash cools down and is back to
// the ready look on the first frame dashReady is true.
const MOBILE = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('DASH style is cooling after a tap-dash and ready after the cooldown', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext(MOBILE);
  const page = await context.newPage();
  await page.goto(`${baseURL}?e2e=1&seed=7${RENDERER_PARAM}`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.__arena?.ready === true, null, { timeout: 30_000 });
  await page.evaluate(() => window.__arena.control.startRun({}));
  await page.waitForFunction(() => window.__arena.state?.hasTouchControls === true);
  await wait(500);

  let s = await page.evaluate(() => window.__arena.state);
  expect(s.player.dashReady).toBe(true);
  expect(s.touchDash.cooling).toBe(false);

  const rect = await page.evaluate(() =>
    document.querySelector('canvas').getBoundingClientRect().toJSON(),
  );
  const x = rect.x + (s.touchDash.x * rect.width) / s.touchDash.w;
  const y = rect.y + (s.touchDash.y * rect.height) / s.touchDash.h;
  const cdp = await context.newCDPSession(page);
  const touch = (type, pts) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: pts.map(([a, b, id]) => ({ x: a, y: b, id })),
    });
  await touch('touchStart', [[x, y, 1]]);
  await touch('touchEnd', []);

  await page.waitForFunction(() => window.__arena.state.player.dashReady === false);
  await wait(60);
  s = await page.evaluate(() => window.__arena.state);
  expect(s.player.dashReady).toBe(false);
  expect(s.touchDash.cooling).toBe(true);

  await page.waitForFunction(() => window.__arena.state.player.dashReady === true, null, {
    timeout: 10_000,
  });
  await wait(100);
  s = await page.evaluate(() => window.__arena.state);
  expect(s.touchDash.cooling).toBe(false);
  await context.close();
});
