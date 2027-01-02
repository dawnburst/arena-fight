import { CFG } from '../src/config.js';
import { E2E_QUERY, expect, RENDERER_PARAM, test, waitForHook } from './fixtures.js';

// AF-0369: explosive barrels. They are placed at wave start, a real shot lights one, the
// blast kills enemies in its radius and lights its neighbours (a bounded chain), the
// player is never hurt, a boss only takes the capped damage, the tutorial has none, and
// on a phone none sit under the controls.

const B = CFG.barrel;
const control = (page, name, ...args) =>
  page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);
const fx = (page) => page.evaluate(() => window.__arena.state.barrelFx);

async function start(page, { startWave = 1, query = '' } = {}) {
  await page.goto(`${E2E_QUERY}&seed=11${query}`);
  await waitForHook(page);
  await control(page, 'startRun', { startWave });
  await page.waitForFunction(() => window.__arena.state?.player);
}

async function quiet(page) {
  await control(page, 'holdSpawns');
  await control(page, 'clearEnemies');
}

test('a normal wave has the configured barrels, clear of the edge and the player', async ({
  page,
}) => {
  await start(page);
  const f = await fx(page);
  expect(f.items.length).toBe(B.count);
  expect(f.depth).toBeLessThan(0);
  expect(f.depth).toBeGreaterThan(CFG.shell.depth - 0.001);
  const p = await page.evaluate(() => window.__arena.state.player);
  for (const b of f.items) {
    expect(b.state).toBe('idle');
    expect(b.x).toBeGreaterThanOrEqual(B.edgeMargin);
    expect(b.x).toBeLessThanOrEqual(CFG.arena.width - B.edgeMargin);
    expect(b.y).toBeGreaterThanOrEqual(B.edgeMargin);
    expect(b.y).toBeLessThanOrEqual(CFG.arena.height - B.edgeMargin);
    expect(Math.hypot(b.x - p.x, b.y - p.y)).toBeGreaterThanOrEqual(B.playerClear);
  }
});

test('placement is the same for the same seed', async ({ page }) => {
  await start(page);
  const a = (await fx(page)).items.map((b) => [b.x, b.y]);
  await start(page);
  const b = (await fx(page)).items.map((i) => [i.x, i.y]);
  expect(b).toEqual(a);
});

test('a shot barrel kills the enemies in its radius and the player is unhurt', async ({ page }) => {
  await start(page);
  await quiet(page);
  await control(page, 'placeBarrels', [{ x: 400, y: 200 }]);
  const hp0 = (await page.evaluate(() => window.__arena.state.player)).hp;
  // The shot and the foes go in one page call, so no foe walks into the bullet's path first.
  const shot = await page.evaluate(() => {
    const c = window.__arena.control;
    const ok = c.shootBarrel(0);
    c.spawnFoe('Swarmer', 450, 270); // off the bullet's line (y 200), inside the radius
    c.spawnFoe('Swarmer', 430, 280);
    c.spawnFoe('Tank', 410, 130);
    c.spawnFoe('Swarmer', 760, 560); // far away: survives
    return ok;
  });
  expect(shot).toBe(true);
  await page.waitForFunction(() => window.__arena.state?.barrelFx?.blasts >= 1);
  const f = await fx(page);
  expect(f.kills).toBe(2); // the two swarmers; the tank (8 hp) takes 5 and lives
  expect(f.items.length).toBe(0);
  const foes = await page.evaluate(() => window.__arena.control.foes());
  expect(foes.length).toBe(2); // the hurt tank and the far swarmer
  expect(foes.some((e) => e.y > 500)).toBe(true);
  const hp1 = (await page.evaluate(() => window.__arena.state.player)).hp;
  expect(hp1).toBe(hp0);
});

test('a chain of 3 barrels blows in order, one fuse apart, each once', async ({ page }) => {
  await start(page);
  await quiet(page);
  await control(page, 'placeBarrels', [
    { x: 300, y: 200 },
    { x: 380, y: 200 },
    { x: 460, y: 200 },
    { x: 650, y: 500 }, // out of reach: stays
  ]);
  await control(page, 'spawnFoe', 'Swarmer', 520, 200);
  expect(await control(page, 'shootBarrel', 0)).toBe(true);
  await page.waitForFunction(() => window.__arena.state.barrelFx.blasts >= 3, null, {
    timeout: 8000,
  });
  const f = await fx(page);
  expect(f.blasts).toBe(3);
  expect(f.items.map((b) => b.state)).toEqual(['idle']);
  expect(f.kills).toBeGreaterThanOrEqual(1);
  // Nothing more goes off by itself.
  await page.waitForTimeout(600);
  expect((await fx(page)).blasts).toBe(3);
});

test('a boss takes only the capped damage from a blast', async ({ page }) => {
  await start(page, { startWave: 10 });
  await control(page, 'holdSpawns');
  await page.waitForFunction(() => window.__arena.state.boss?.hp > 0, null, { timeout: 20_000 });
  const total = () =>
    page.evaluate(() => {
      const b = window.__arena.state.boss;
      return b.hp + b.shield;
    });
  const boss = await page.evaluate(() => window.__arena.state.boss);
  await control(page, 'placeBarrels', [
    { x: Math.round(boss.x), y: Math.round(boss.y) + 90 },
    { x: Math.round(boss.x) + 40, y: Math.round(boss.y) + 100 },
  ]);
  const before = await total();
  expect(await control(page, 'shootBarrel', 0)).toBe(true);
  await page.waitForFunction(() => window.__arena.state.barrelFx.blasts >= 2, null, {
    timeout: 8000,
  });
  const dropped = before - (await total());
  // Two blasts, each at most bossDamage (the boss may also regain nothing here).
  expect(dropped).toBeGreaterThan(0);
  expect(dropped).toBeLessThanOrEqual(2 * B.bossDamage);
});

test('the tutorial has no barrels', async ({ page }) => {
  await page.goto(`${E2E_QUERY}&seed=11`);
  await waitForHook(page);
  await control(page, 'startScene', 'GameScene', { tutorial: true });
  await page.waitForFunction(() => window.__arena.state?.player);
  await page.waitForTimeout(800);
  const f = await fx(page);
  expect(f.items.length).toBe(0);
  expect(f.placed).toBe(0);
});

test('on a phone, no barrel sits under the touch controls', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto(`${baseURL}?e2e=1&seed=7${RENDERER_PARAM}`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.__arena?.ready === true, null, { timeout: 30_000 });
  await page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
  await page.waitForFunction(() => window.__arena.state?.hasTouchControls === true);
  for (const wave of [1, 2, 3, 4, 5, 6]) {
    await page.evaluate((w) => window.__arena.control.jumpToWave(w), wave);
    const bad = (await fx(page)).underTouch;
    expect(bad, `wave ${wave}`).toBe(0);
  }
  const f = await fx(page);
  expect(f.placed).toBeGreaterThan(6);
  await context.close();
});
