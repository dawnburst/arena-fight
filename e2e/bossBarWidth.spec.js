import { E2E_QUERY, expect, test } from './fixtures.js';

// AF-0173: the boss bar is capped at CFG.boss.bar.width (560) but must shrink on
// narrow canvases so it clears the touch MENU button and the right-aligned
// Combo / "N left" HUD text.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const touch = (w, h) => ({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });

async function boot(browser, baseURL, opts) {
  const context = await browser.newContext(opts);
  const page = await context.newPage();
  await page.goto(`${baseURL}${E2E_QUERY}&seed=7`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.__arena?.activeSceneKeys?.length > 0, null, {
    timeout: 30_000,
  });
  await wait(800);
  return { context, page };
}

async function startBoss(page) {
  await page.evaluate(() => window.__arena.control.startRun({ startWave: 10 }));
  await page.waitForFunction(() => window.__arena.state?.boss, null, { timeout: 30_000 });
  await page.waitForFunction(() => window.__arena.bossBarInfo() !== null, null, {
    timeout: 15_000,
  });
  await wait(300);
}

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

async function assertClear(page, gameWidth) {
  const info = await page.evaluate(() => window.__arena.bossBarInfo());
  const layout = await page.evaluate(() => window.__arena.textLayout());
  const bg = info.bg;
  expect(bg.x, 'bar inside canvas').toBeGreaterThanOrEqual(0);
  expect(bg.x + bg.w, 'bar inside canvas').toBeLessThanOrEqual(gameWidth);
  const boxes = layout.texts.filter((t) => /^(Combo|Wave)\b|left$|^MENU$/.test(t.text));
  expect(
    boxes.some((t) => t.text.startsWith('Combo')),
    'Combo present',
  ).toBe(true);
  for (const t of boxes) expect(overlap(bg, t), `bar overlaps "${t.text}"`).toBe(false);
  for (const b of layout.buttons) expect(overlap(bg, b), `bar overlaps button ${b.id}`).toBe(false);
  // Fills share the background's inner width.
  expect(info.hp.w).toBeCloseTo(bg.w - 6, 0);
  expect(info.shield.w).toBeCloseTo(bg.w - 6, 0);
  return info;
}

for (const [w, h] of [
  [680, 600],
  [600, 600],
]) {
  test(`boss bar clears MENU, Combo and N left at ${w}x${h} touch`, async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await boot(browser, baseURL, touch(w, h));
    await startBoss(page);
    const info = await assertClear(page, w);
    expect(info.bg.w).toBeLessThan(566);
    await context.close();
  });
}

test('boss bar reflows on resize during a boss wave (844 to 680)', async ({ browser, baseURL }) => {
  const { context, page } = await boot(browser, baseURL, touch(844, 390));
  await startBoss(page);
  let info = await page.evaluate(() => window.__arena.bossBarInfo());
  expect(info.hp.w).toBeCloseTo(560, 0);
  await page.setViewportSize({ width: 680, height: 600 });
  await page.waitForFunction(() => window.__arena.viewportInfo().game.width === 680, null, {
    timeout: 10_000,
  });
  await wait(500);
  info = await assertClear(page, 680);
  expect(info.hp.w).toBeLessThan(560);
  await context.close();
});

test('boss bar fill drains within the clamped width', async ({ browser, baseURL }) => {
  const { context, page } = await boot(browser, baseURL, touch(680, 600));
  await startBoss(page);
  const info = await page.evaluate(() => window.__arena.bossBarInfo());
  expect(info.scaleX.hp).toBeGreaterThan(0);
  expect(info.scaleX.hp).toBeLessThanOrEqual(1);
  // displayWidth = base width * scaleX, so the full-bar width is the clamped one.
  const full = info.hp.w / info.scaleX.hp;
  expect(full).toBeCloseTo(info.bg.w - 6, 0);
  expect(full).toBeLessThan(560);
  await context.close();
});

test('boss bar stays 560 px wide at desktop 800x600 and 844x390 touch', async ({
  browser,
  baseURL,
}) => {
  for (const opts of [{ viewport: { width: 800, height: 600 } }, touch(844, 390)]) {
    const { context, page } = await boot(browser, baseURL, opts);
    await startBoss(page);
    const info = await page.evaluate(() => window.__arena.bossBarInfo());
    expect(info.hp.w / info.scaleX.hp).toBeCloseTo(560, 0);
    expect(info.bg.w).toBeCloseTo(566, 0);
    await context.close();
  }
});
