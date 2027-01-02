import { CFG } from '../src/config.js';
import { BASE_QUERY, expect, test, waitForHook } from './fixtures.js';

// AF-0366: colour splats. A kill leaves paint in its type's colour, it fades in about
// 7 s, the count is capped, Low and reduce effects trim it, and it sits below the
// poison puddle, on Canvas and WebGL. `quality=high` is forced for the full look
// (Canvas is Low under Auto).

const control = (page, name, ...args) =>
  page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);
const fx = (page) => page.evaluate(() => window.__arena.state.splatFx);

async function start(page, renderer, quality, extra = '') {
  await page.goto(`${BASE_QUERY}&renderer=${renderer}&quality=${quality}${extra}`);
  await waitForHook(page);
  await control(page, 'startRun', { startWave: 1 });
  await page.waitForFunction(() => window.__arena.state?.player);
  await control(page, 'holdSpawns');
  await control(page, 'clearEnemies');
}

for (const renderer of ['canvas', 'webgl']) {
  test(`kills leave one colour per type, below the puddle, and it fades on ${renderer}`, async ({
    page,
  }) => {
    await start(page, renderer, 'high');
    const types = ['Swarmer', 'Dasher', 'Tank', 'Healer'];
    for (const [i, t] of types.entries()) await control(page, 'spawnFoe', t, 150 + i * 120, 200);
    await control(page, 'hitFoes', 999);
    const first = await fx(page);
    expect(first.made).toBe(4);
    expect(first.live).toBe(4);
    expect(first.depth).toBeLessThan(-10); // under the red edge strips and the puddle (2.5)
    expect(first.depth).toBeGreaterThan(-19);
    const colors = first.items.map((i) => i.color);
    expect(new Set(colors).size).toBe(4);
    expect(first.items.map((i) => i.type).sort()).toEqual(['dasher', 'healer', 'swarmer', 'tank']);
    for (const item of first.items) {
      expect(item.color).toBe(CFG.splat.colors[item.type]);
      expect(item.alpha).toBeCloseTo(0.7, 2);
    }
    // Fading: well before 7 s it is still there, by 8 s it is gone and the pool is clean.
    await page.waitForFunction(() => window.__arena.state.splatFx.items[0]?.age > 1000);
    expect((await fx(page)).live).toBe(4);
    await page.waitForFunction(() => window.__arena.state.splatFx.items[0]?.alpha < 0.6, null, {
      timeout: 9000,
    });
    const fading = await fx(page);
    expect(fading.items[0].age).toBeGreaterThan(5000);
    await page.waitForFunction(() => window.__arena.state.splatFx.live === 0, null, {
      timeout: 5000,
    });
    const end = await fx(page);
    expect(end.live).toBe(0);
    expect(end.peak).toBe(4);
  });

  test(`a splat next to a poison puddle draws under it on ${renderer}`, async ({ page }) => {
    await start(page, renderer, 'high');
    await control(page, 'spawnFoe', 'Swarmer', 300, 300);
    await control(page, 'hitFoes', 999);
    await control(page, 'spawnPoisonPuddle', 400, 300);
    expect((await fx(page)).depth).toBeLessThan(2.5); // the puddle's depth
    expect((await fx(page)).live).toBe(1);
  });

  test(`many kills stay under the cap on ${renderer}`, async ({ page }) => {
    await start(page, renderer, 'high');
    for (let i = 0; i < 55; i++) {
      await control(page, 'spawnFoe', 'Swarmer', 40 + (i % 14) * 52, 120 + Math.floor(i / 14) * 60);
    }
    await control(page, 'hitFoes', 999);
    const f = await fx(page);
    expect(f.made).toBeGreaterThan(50); // a foe on the player can die on contact first
    expect(f.live).toBe(40);
    expect(f.peak).toBeLessThanOrEqual(40);
  });

  test(`Low quality keeps few and reduce effects keeps paler ones on ${renderer}`, async ({
    page,
  }) => {
    await start(page, renderer, 'low');
    for (let i = 0; i < 20; i++) await control(page, 'spawnFoe', 'Dasher', 60 + i * 35, 150);
    await control(page, 'hitFoes', 999);
    const low = await fx(page);
    expect(low.live).toBe(10);

    await start(page, renderer, 'high', '&reduceEffects=1');
    for (let i = 0; i < 30; i++) await control(page, 'spawnFoe', 'Dasher', 40 + i * 25, 150);
    await control(page, 'hitFoes', 999);
    const reduced = await fx(page);
    expect(reduced.live).toBe(20);
    expect(reduced.items[0].alpha).toBeLessThan(0.7);
    expect(reduced.items[0].alpha).toBeGreaterThan(0.4);
  });
}
