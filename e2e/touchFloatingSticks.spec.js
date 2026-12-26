import { expect, RENDERER_PARAM, test } from './fixtures.js';

// AF-0194: floating twin sticks. A thumb that lands anywhere on the right half
// must not aim until it moves (the old fixed base aimed "up-left" of a corner
// ring), and a drag to the right from there aims about 0 rad.
const MOBILE = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function bootRun(browser, baseURL) {
  const context = await browser.newContext(MOBILE);
  const page = await context.newPage();
  await page.goto(`${baseURL}?e2e=1&seed=7${RENDERER_PARAM}`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.__arena?.ready === true, null, { timeout: 30_000 });
  await page.evaluate(() => window.__arena.control.startRun({}));
  await page.waitForFunction(() => window.__arena.state?.hasTouchControls === true);
  await wait(500);
  return { context, page };
}

const touch = (cdp, type, points) =>
  cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map(([x, y, id]) => ({ x, y, id })),
  });

test('touch at the top of the right half does not aim; a rightward drag aims ~0 rad', async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await bootRun(browser, baseURL);
  const cdp = await context.newCDPSession(page);
  const rect = await page.evaluate(() =>
    document.querySelector('canvas').getBoundingClientRect().toJSON(),
  );
  const x = rect.x + rect.width * 0.62;
  const y = rect.y + rect.height * 0.15;

  await touch(cdp, 'touchStart', [[x, y, 1]]);
  await wait(250);
  let s = await page.evaluate(() => window.__arena.state);
  expect(s.touchFiring).toBe(true); // thumb down fires
  expect(s.touchAim).toBeNull(); // but a thumb that has not moved does not aim

  await touch(cdp, 'touchMove', [[x + 40, y, 1]]);
  await wait(250);
  s = await page.evaluate(() => window.__arena.state);
  expect(s.touchAim).not.toBeNull();
  expect(Math.abs(s.touchAim)).toBeLessThan(0.1);

  await touch(cdp, 'touchEnd', []);
  await wait(200);
  s = await page.evaluate(() => window.__arena.state);
  expect(s.touchFiring).toBe(false);
  await context.close();
});

test('stick radius is at least 55 CSS px on a 390x844 landscape phone', async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await bootRun(browser, baseURL);
  const info = await page.evaluate(() => window.__arena.viewportInfo());
  const cssPerLogical = info.rect.height / 600;
  const r = await page.evaluate(() => window.__arena.state.touchStickRadius);
  expect(r * cssPerLogical).toBeGreaterThanOrEqual(55);
  await context.close();
});
