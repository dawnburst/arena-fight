import { E2E_QUERY, expect, test } from './fixtures.js';

// AF-0368: fast kills show DOUBLE / TRIPLE / AWESOME / UNSTOPPABLE / LEGENDARY. The
// message shows at the kill, is the only one, clears by itself (game steps), and its
// bounds never touch the HUD, the player or the touch controls, at 800x600 and on a
// phone (844x390, FIT). Kills and reads happen in one page call: no timing involved.

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const DESKTOP = { viewport: { width: 800, height: 600 } };
const MOBILE = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };
const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

async function boot(browser, baseURL, opts, renderer, extra = '') {
  const context = await browser.newContext(opts);
  const page = await context.newPage();
  const url = `${baseURL}${E2E_QUERY}&seed=7&renderer=${renderer}${extra}`;
  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.__arena?.activeSceneKeys?.length > 0, null, {
    timeout: 30_000,
  });
  await wait(800);
  return { context, page };
}

async function startRun(page, startWave = 1) {
  await page.evaluate((w) => window.__arena.control.startRun({ startWave: w }), startWave);
  await page.waitForFunction(() => window.__arena.state?.player, null, { timeout: 30_000 });
  await page.evaluate(() => {
    window.__arena.control.holdSpawns();
    window.__arena.control.clearEnemies();
  });
}

// Kills `n` swarmers in the same step and returns the kill message state right after.
const killSwarmers = (page, n) =>
  page.evaluate((count) => {
    const c = window.__arena.control;
    for (let i = 0; i < count; i++) c.spawnFoe('Swarmer', 250 + (i % 10) * 24, 200 + (i >> 3) * 24);
    c.hitFoes(999);
    return window.__arena.state.killMessage;
  }, n);

// Every HUD piece, the player and the touch zones must stay clear; it must be on the canvas.
function expectClear(km, canvas) {
  expect(km.visible, 'message visible').toBe(true);
  expect(Object.keys(km.avoid)).toEqual(expect.arrayContaining(['combo', 'wave', 'player']));
  const b = km.bounds;
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.x + b.w).toBeLessThanOrEqual(canvas.width);
  expect(b.y + b.h).toBeLessThanOrEqual(canvas.height);
  for (const [name, box] of Object.entries(km.avoid)) {
    expect(
      hit(b, box),
      `message ${JSON.stringify(b)} overlaps ${name} ${JSON.stringify(box)}`,
    ).toBe(false);
  }
}

const CASES = [
  [2, 'DOUBLE!'],
  [3, 'TRIPLE!'],
  [5, 'AWESOME!'],
  [8, 'UNSTOPPABLE!'],
  [12, 'LEGENDARY!'],
];

for (const renderer of ['canvas', 'webgl']) {
  for (const [label, opts] of [
    ['800x600', DESKTOP],
    ['844x390 touch', MOBILE],
  ]) {
    test(`fast kills show their word, clear of the HUD, at ${label} on ${renderer}`, async ({
      browser,
      baseURL,
    }) => {
      const { context, page } = await boot(browser, baseURL, opts, renderer, '&quality=high');
      await startRun(page);
      // Mobile FIT keeps 600 logical rows and widens to the window's aspect.
      const canvas = await page.evaluate(() => window.__arena.viewportInfo().game);
      const idle = await page.evaluate(() => window.__arena.state.killMessage);
      expect(idle.visible).toBe(false);
      // A single kill shows nothing.
      expect((await killSwarmers(page, 1)).visible).toBe(false);
      await page.waitForFunction(() => window.__arena.state.killMessage.streak === 1);
      await page.waitForFunction(() => window.__arena.state.killMessage.streak === 0);
      // A streak shows the tiers in order, one message at a time.
      for (const [kills, word] of CASES) {
        await page.evaluate(() => window.__arena.control.clearEnemies());
        // A new streak needs a gap: wait for the message and the window to end.
        await page.waitForFunction(
          () =>
            !window.__arena.state.killMessage.visible &&
            window.__arena.state.killMessage.streak === 0,
          null,
          { timeout: 15_000 },
        );
        const km = await killSwarmers(page, kills);
        expect(km.text).toBe(word);
        expectClear(km, canvas);
        expect(km.shown).toBeGreaterThan(0);
      }
      // It clears on game steps, alone.
      await page.waitForFunction(() => !window.__arena.state.killMessage.visible, null, {
        timeout: 15_000,
      });
      await context.close();
    });
  }
}

test('the message moves to the lower slot when the player stands in the upper one', async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await boot(browser, baseURL, DESKTOP, 'canvas', '&quality=high');
  await startRun(page);
  const first = await killSwarmers(page, 2);
  expect(first.slot).toBe('upper');
  await page.waitForFunction(() => !window.__arena.state.killMessage.visible, null, {
    timeout: 15_000,
  });
  await page.waitForFunction(() => window.__arena.state.killMessage.streak === 0);
  await page.evaluate(() => window.__arena.control.placePlayer(400, 128));
  const km = await killSwarmers(page, 2);
  expect(km.slot).toBe('lower');
  expectClear(km, { width: 800, height: 600 });
  await context.close();
});

test('an older streak ends: a kill after a long gap starts again at one', async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await boot(browser, baseURL, DESKTOP, 'canvas', '&quality=high');
  await startRun(page);
  await killSwarmers(page, 1);
  await page.waitForFunction(() => window.__arena.state.killMessage.streak === 1);
  // 1.1 s of game steps later the window is over: the next kill is kill 1 again.
  await wait(1700);
  expect((await killSwarmers(page, 1)).visible).toBe(false);
  await context.close();
});

test('Reduce effects shows the word static, Low keeps it without the shadow', async ({
  browser,
  baseURL,
}) => {
  const reduced = await boot(browser, baseURL, DESKTOP, 'canvas', '&quality=high&reduceEffects=1');
  await startRun(reduced.page);
  const a = await killSwarmers(reduced.page, 3);
  expect(a).toMatchObject({ visible: true, text: 'TRIPLE!', scale: 1, shadow: true });
  await reduced.context.close();

  const low = await boot(browser, baseURL, DESKTOP, 'canvas', '&quality=low&reduceEffects=0');
  await startRun(low.page);
  const b = await killSwarmers(low.page, 3);
  expect(b).toMatchObject({ visible: true, text: 'TRIPLE!', scale: 1, shadow: false });
  await low.context.close();

  const high = await boot(browser, baseURL, DESKTOP, 'canvas', '&quality=high&reduceEffects=0');
  await startRun(high.page);
  const c = await killSwarmers(high.page, 3);
  expect(c).toMatchObject({ visible: true, text: 'TRIPLE!', shadow: true });
  expect(c.scale).toBeGreaterThan(1); // the pop; it eases back on game steps
  await high.page.waitForFunction(() => window.__arena.state.killMessage.scale === 1);
  await high.context.close();
});

for (const [label, opts] of [
  ['800x600', DESKTOP],
  ['844x390 touch', MOBILE],
]) {
  test(`in a boss wave the message stays clear of the boss bar at ${label}`, async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await boot(browser, baseURL, opts, 'canvas', '&quality=high');
    await page.evaluate(() => window.__arena.control.startRun({ startWave: 10 }));
    await page.waitForFunction(() => window.__arena.bossBarInfo() !== null, null, {
      timeout: 30_000,
    });
    await page.evaluate(() => {
      window.__arena.control.holdSpawns();
      window.__arena.control.clearEnemies();
    });
    const km = await killSwarmers(page, 5);
    expect(km.text).toBe('AWESOME!');
    expect(Object.keys(km.avoid)).toContain('bossBar');
    expectClear(km, await page.evaluate(() => window.__arena.viewportInfo().game));
    await context.close();
  });
}

test('a resize keeps the message on the canvas and clear of the HUD', async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await boot(browser, baseURL, MOBILE, 'canvas', '&quality=high');
  await startRun(page);
  expect((await killSwarmers(page, 12)).text).toBe('LEGENDARY!');
  const before = await page.evaluate(() => window.__arena.viewportInfo().game);
  await page.setViewportSize({ width: 932, height: 430 });
  await page.waitForFunction((w) => window.__arena.viewportInfo().game.width !== w, before.width, {
    timeout: 10_000,
  });
  const km = await page.evaluate(() => window.__arena.state.killMessage);
  expectClear(km, await page.evaluate(() => window.__arena.viewportInfo().game));
  await context.close();
});

test('the message hides under the pause menu and is back on resume', async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await boot(browser, baseURL, DESKTOP, 'canvas', '&quality=high');
  await startRun(page);
  expect((await killSwarmers(page, 3)).text).toBe('TRIPLE!');
  await page.evaluate(() => window.__arena.control.togglePause());
  expect(await page.evaluate(() => window.__arena.state.killMessage.visible)).toBe(false);
  await page.evaluate(() => window.__arena.control.togglePause());
  expect(await page.evaluate(() => window.__arena.state.killMessage.text)).toBe('TRIPLE!');
  await context.close();
});
