import { expect, test } from './fixtures.js';

// AF-0196: touch aim assist. An enemy ~8 deg off the stick direction bends the
// aim toward it (and the crosshair follows); desktop and testInput aim are
// unchanged.
const MOBILE = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const state = (page) => page.evaluate(() => window.__arena.state);
const DEG8 = (8 * Math.PI) / 180;

async function bootRun(browser, baseURL) {
  const context = await browser.newContext(MOBILE);
  const page = await context.newPage();
  await page.goto(`${baseURL}?e2e=1&seed=7`);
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

// A swarmer 300 px from (400,300) at bearing +8 deg; it closes along that line.
const spawnAt8Deg = (page) =>
  page.evaluate((a) => {
    const c = window.__arena.control;
    c.placePlayer(400, 300);
    c.spawnProbeEnemy(400 + 300 * Math.cos(a), 300 + 300 * Math.sin(a));
  }, DEG8);

test('touch aim bends toward an enemy 8 deg off the stick, and the crosshair follows', async ({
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

  // Control: no enemy -> aim is the raw stick angle.
  await page.evaluate(() => window.__arena.control.placePlayer(400, 300));
  await touch(cdp, 'touchStart', [[x, y, 1]]);
  await touch(cdp, 'touchMove', [[x + 40, y, 1]]);
  await wait(300);
  let s = await state(page);
  expect(Math.abs(s.player.aim - s.touchAim)).toBeLessThan(1e-6);

  await spawnAt8Deg(page);
  await wait(150);
  s = await state(page);
  const raw = s.touchAim;
  expect(Math.abs(raw)).toBeLessThan(0.02);
  // Moved toward the enemy (positive), by about strength * 8 deg * 2/3 (the
  // pull fades in the outer half of the cone), not a snap.
  expect(s.player.aim - raw).toBeGreaterThan(0.03);
  expect(s.player.aim - raw).toBeLessThan(DEG8 * 0.9);
  // The crosshair is drawn at the assisted angle.
  expect(Math.abs(s.aimReticle.y - (s.player.y + 160 * Math.sin(s.player.aim)))).toBeLessThan(2);
  expect(Math.abs(s.aimReticle.x - (s.player.x + 160 * Math.cos(s.player.aim)))).toBeLessThan(2);
  await context.close();
});

test('touch aim ignores an enemy outside the cone', async ({ browser, baseURL }) => {
  const { context, page } = await bootRun(browser, baseURL);
  const cdp = await context.newCDPSession(page);
  const rect = await page.evaluate(() =>
    document.querySelector('canvas').getBoundingClientRect().toJSON(),
  );
  const x = rect.x + rect.width * 0.7;
  const y = rect.y + rect.height * 0.5;
  await page.evaluate(() => {
    const c = window.__arena.control;
    c.placePlayer(400, 300);
    const a = (30 * Math.PI) / 180;
    c.spawnProbeEnemy(400 + 300 * Math.cos(a), 300 + 300 * Math.sin(a));
  });
  await touch(cdp, 'touchStart', [[x, y, 1]]);
  await touch(cdp, 'touchMove', [[x + 40, y, 1]]);
  await wait(200);
  const s = await state(page);
  expect(Math.abs(s.player.aim - s.touchAim)).toBeLessThan(1e-6);
  await context.close();
});

test('desktop aim stays at the mouse angle with an enemy near the line', async ({ game }) => {
  const page = game.page;
  await page.evaluate(() => window.__arena.control.startRun({}));
  await game.waitForScene('GameScene');
  await page.evaluate(() => window.__arena.control.clearEnemies());
  await spawnAt8Deg(page);
  const box = await page.evaluate(() =>
    document.querySelector('canvas').getBoundingClientRect().toJSON(),
  );
  const info = await page.evaluate(() => window.__arena.viewportInfo());
  const k = info.rect.width / 800;
  // Mouse straight right of the player (400,300) -> world angle 0.
  await page.mouse.move(box.x + 700 * k, box.y + 300 * (box.height / 600));
  await wait(150);
  const s = await state(page);
  expect(Math.abs(s.player.aim)).toBeLessThan(0.03);
});
