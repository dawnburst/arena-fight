import { BASE_QUERY, E2E_QUERY, expect, pressKey, test, waitForHook } from './fixtures.js';

// AF-0226: low-quality mode. The Auto value depends on the renderer (Canvas is
// low), so assertions about it read the renderer first.

const MOBILE = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };
const ROW = { x: 580, y: 88 }; // the QUALITY row, in game px

const quality = (page) => page.evaluate(() => window.__arena.quality());
const stored = (page) => page.evaluate(() => window.__arena.save.settings.quality);
const rowText = (page) =>
  page.evaluate(() => {
    const texts = window.__arena.textLayout().texts.map((t) => t.text);
    return texts[texts.indexOf('QUALITY') + 1];
  });
const isCanvas = (page) =>
  page.evaluate(() => document.querySelector('#game canvas').getContext('2d') !== null);

async function openSettings(page) {
  await page.evaluate(() => window.__arena.control.startScene('SettingsScene'));
  await page.waitForFunction(() => window.__arena.textLayout().texts.some((t) => t.text === 'Q'));
}

test('Q and a click cycle Auto, High, Low, and the choice survives a reload', async ({ game }) => {
  const { page } = game;
  const auto = (await isCanvas(page)) ? 'AUTO · LOW' : 'AUTO · HIGH';
  await openSettings(page);
  expect(await rowText(page)).toBe(auto);
  await pressKey(page, 'q');
  expect(await stored(page)).toBe('high');
  expect(await rowText(page)).toBe('HIGH');
  expect((await quality(page)).low).toBe(false);
  await page.locator('#game canvas').click({ position: ROW });
  expect(await stored(page)).toBe('low');
  expect((await quality(page)).low).toBe(true);

  await page.reload();
  await waitForHook(page);
  expect(await stored(page)).toBe('low');
  await openSettings(page);
  expect(await rowText(page)).toBe('LOW');
  await pressKey(page, 'q');
  expect(await stored(page)).toBe('auto');
  expect(await rowText(page)).toBe(auto);
});

test('a tap on the row cycles the setting on a phone', async ({ browser, baseURL }) => {
  const context = await browser.newContext(MOBILE);
  try {
    const page = await context.newPage();
    await page.goto(`${baseURL}${E2E_QUERY}`);
    await waitForHook(page);
    await page.evaluate(() => window.__arena.control.startScene('SettingsScene'));
    await page.waitForFunction(() =>
      window.__arena.textLayout().texts.some((t) => t.text === 'QUALITY'),
    );
    const { rect, game } = await page.evaluate(() => window.__arena.viewportInfo());
    const box = await page.locator('#game canvas').boundingBox();
    const scale = rect.width / game.width;
    await page.touchscreen.tap(box.x + ROW.x * scale, box.y + ROW.y * scale);
    await expect.poll(() => stored(page)).toBe('high');
  } finally {
    await context.close();
  }
});

test('?quality= wins over the setting and is not stored', async ({ game }) => {
  const { page } = game;
  await page.evaluate(() => {
    const save = window.__arena.save;
    save.settings.quality = 'low';
    localStorage.setItem('arenaFight.save.v1', JSON.stringify(save));
  });
  await page.goto(`${E2E_QUERY}&quality=high`);
  await waitForHook(page);
  expect(await quality(page)).toEqual({ low: false, override: 'high' });
  await openSettings(page);
  expect(await rowText(page)).toBe('URL: HIGH');
  // Neither Q nor a click changes the saved choice while the URL wins.
  await pressKey(page, 'q');
  await page.locator('#game canvas').click({ position: ROW });
  await page.waitForTimeout(100);
  expect(await rowText(page)).toBe('URL: HIGH');
  expect(await stored(page)).toBe('low');
});

// The same staged fight at each quality: fewer shards in Low, the same warning
// flash colours and the same hitbox.
test('low quality drops shards, not the warning flash or the hitbox', async ({ page }) => {
  const results = {};
  for (const level of ['high', 'low']) {
    await page.goto(`${E2E_QUERY}&seed=5&quality=${level}`);
    await waitForHook(page);
    await page.evaluate(() => window.__arena.control.startRun({}));
    await page.waitForFunction(() => window.__arena.state?.player);
    await page.evaluate(() => {
      const c = window.__arena.control;
      c.holdSpawns();
      c.clearEnemies();
      c.spawnFoe('Firecaster', 200, 150, { windup: true });
    });
    const tints = new Set();
    for (let i = 0; i < 12; i++) {
      await page.waitForTimeout(45);
      tints.add((await page.evaluate(() => window.__arena.control.foes()))[0].tint);
    }
    const [foe] = await page.evaluate(() => window.__arena.control.foes());
    results[level] = {
      tints: [...tints].sort(),
      body: foe.body,
      shards: await page.evaluate(() => window.__arena.control.killFoes()),
    };
  }
  expect(results.high.tints.length).toBe(2);
  expect(results.low.tints).toEqual(results.high.tints);
  expect(results.high.body.r).toBeGreaterThan(0);
  expect(results.low.body).toEqual(results.high.body);
  expect(results.high.shards).toBeGreaterThan(results.low.shards);
  expect(results.low.shards).toBe(3);
});

// Real wiring of the detection, without the frame cap: animation frames are
// delayed to about 15 per second. WebGL is forced, so Auto starts as High.
test('a slow run switches Auto to low', async ({ page }) => {
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => setTimeout(() => raf(cb), 60);
  });
  await page.goto(`${BASE_QUERY.replace('&fps=30', '')}&renderer=webgl`);
  await waitForHook(page);
  expect((await quality(page)).low).toBe(false);
  await page.evaluate(() => window.__arena.control.startRun({}));
  await page.waitForFunction(() => window.__arena.quality().low, null, { timeout: 25_000 });
});
