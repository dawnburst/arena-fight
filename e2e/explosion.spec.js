import { BASE_QUERY, expect, test, waitForHook } from './fixtures.js';

// AF-0364: pixel explosions. A bomber blast and a Plasma splash start the effect, it
// stays inside the real damage radius and under its cap, and it cleans up. The counts
// are read in the same page call as the trigger where they must be exact.
// `quality=high` is forced for the layered look (Canvas is Low under Auto).

const control = (page, name, ...args) =>
  page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);
const fx = (page) => page.evaluate(() => window.__arena.state.explosionFx);

async function start(page, renderer, quality, extra = '') {
  await page.goto(`${BASE_QUERY}&renderer=${renderer}&quality=${quality}${extra}`);
  await waitForHook(page);
  await control(page, 'startRun', { startWave: 1 });
  await page.waitForFunction(() => window.__arena.state?.player);
  await control(page, 'holdSpawns');
  await control(page, 'clearEnemies');
}

async function settles(page) {
  await page.waitForFunction(
    () => {
      const f = window.__arena.state?.explosionFx;
      return f && f.particles === 0 && f.rings === 0;
    },
    null,
    { timeout: 8000 },
  );
}

for (const renderer of ['canvas', 'webgl']) {
  test(`a bomber blast fills its radius, is capped and cleans up on ${renderer}`, async ({
    page,
  }) => {
    await start(page, renderer, 'high');
    await control(page, 'spawnFoe', 'Bomber', 400, 150);
    await control(page, 'hitFoes', 999);
    const first = await fx(page);
    expect(first.blasts).toBe(1);
    expect(first.particles).toBeGreaterThan(20);
    expect(first.rings).toBe(2);
    await page.waitForFunction(() => window.__arena.state.explosionFx.extent > 40);
    await settles(page);
    const done = await fx(page);
    expect(done.peak).toBeLessThanOrEqual(160 + 8);
    // The drawn edge never passes the bomber's real blast radius (78) and gets close to it.
    expect(done.extent).toBeLessThanOrEqual(78 + 2);
    expect(done.extent).toBeGreaterThan(78 * 0.85);
  });

  test(`a Plasma splash fills its radius on ${renderer}`, async ({ page }) => {
    await start(page, renderer, 'high');
    await control(page, 'spawnFoe', 'Tank', 400, 150, { hp: 50 });
    const radius = await control(page, 'plasmaHit');
    expect(radius).toBe(60);
    const first = await fx(page);
    expect(first.blasts).toBe(1);
    expect(first.particles).toBeGreaterThan(10);
    await settles(page);
    const done = await fx(page);
    expect(done.extent).toBeLessThanOrEqual(radius + 2);
    expect(done.extent).toBeGreaterThan(radius * 0.85);
  });

  test(`many blasts stay under the pool cap on ${renderer}`, async ({ page }) => {
    await start(page, renderer, 'high');
    for (let i = 0; i < 12; i++) {
      await control(page, 'spawnFoe', 'Bomber', 100 + i * 50, 150);
    }
    await control(page, 'hitFoes', 999);
    const f = await fx(page);
    expect(f.blasts).toBe(12);
    expect(f.particles).toBeLessThanOrEqual(160);
    expect(f.rings).toBeLessThanOrEqual(8);
    await settles(page);
  });

  test(`low quality and reduce effects trim it on ${renderer}`, async ({ page }) => {
    const counts = {};
    for (const [name, quality, extra] of [
      ['high', 'high', ''],
      ['low', 'low', ''],
      ['reduced', 'high', '&reduceEffects=1'],
    ]) {
      await start(page, renderer, quality, extra);
      await control(page, 'spawnFoe', 'Bomber', 400, 150);
      await control(page, 'hitFoes', 999);
      counts[name] = await fx(page);
    }
    expect(counts.low.particles).toBeGreaterThan(0);
    expect(counts.low.particles).toBeLessThan(counts.high.particles / 2);
    expect(counts.low.rings).toBe(1);
    expect(counts.reduced.particles).toBeLessThan(counts.high.particles);
    expect(counts.reduced.rings).toBe(1);
  });
}
