import { E2E_QUERY, expect, test } from './fixtures.js';

// AF-0159: the TOUCH setting applies on reload only. Changing it in-session must
// not change what the next run builds (sticks/buttons present or absent).
const MOBILE = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };

async function boot(page, baseURL) {
  await page.goto(`${baseURL}${E2E_QUERY}&seed=7`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.__arena?.ready === true, null, { timeout: 30_000 });
}

async function runState(page) {
  await page.evaluate(() => window.__arena.control.startRun({}));
  await page.waitForFunction(() => window.__arena.state?.hasTouchControls !== undefined);
  return page.evaluate(() => window.__arena.state);
}

test('mobile: TOUCH off in Settings keeps the touch controls until reload', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext(MOBILE);
  const page = await context.newPage();
  await boot(page, baseURL);
  await page.evaluate(() => window.__arena.control.setTouchControls('off'));
  expect((await page.evaluate(() => window.__arena.save)).settings.touchControls).toBe('off');
  const s = await runState(page);
  expect(s.touchMode).toBe(true);
  expect(s.hasTouchControls).toBe(true);
  // After the reload the label asks for, the saved OFF applies.
  await page.reload();
  await page.waitForFunction(() => window.__arena?.ready === true, null, { timeout: 30_000 });
  const after = await runState(page);
  expect(after.touchMode).toBe(false);
  expect(after.hasTouchControls).toBe(false);
  await context.close();
});

test('desktop: TOUCH on in Settings keeps keyboard and mouse until reload', async ({
  page,
  baseURL,
}) => {
  await boot(page, baseURL);
  await page.evaluate(() => window.__arena.control.setTouchControls('on'));
  const s = await runState(page);
  expect(s.touchMode).toBe(false);
  expect(s.hasTouchControls).toBe(false);
});
