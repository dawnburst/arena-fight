import { BASE_QUERY, expect, test, waitForHook, waitSteps } from './fixtures.js';

// AF-0233: hit and kill FX. A non-lethal hit spawns sparks, a heavy kill a ring,
// a shot a muzzle flash, on both renderers; Low quality draws none of it. The
// counts are read in the same page call as the hit, so no timing is involved.
// `quality=high` is forced: Canvas is Low under Auto.

const control = (page, name, ...args) =>
  page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);

async function start(page, renderer, quality) {
  await page.goto(`${BASE_QUERY}&renderer=${renderer}&quality=${quality}`);
  await waitForHook(page);
  await control(page, 'startRun', { startWave: 1 });
  await page.waitForFunction(() => window.__arena.state?.player);
  await control(page, 'holdSpawns');
  await control(page, 'clearEnemies');
}

for (const renderer of ['canvas', 'webgl']) {
  test(`a hit spawns sparks and a heavy kill a ring on ${renderer}`, async ({ page }) => {
    await start(page, renderer, 'high');
    await control(page, 'spawnFoe', 'Tank', 400, 150);
    const hit = await control(page, 'hitFoes', 1);
    expect(hit.sparks).toBe(2);
    expect(hit.rings).toBe(0);
    expect((await control(page, 'hitFoes', 999)).rings).toBe(1);
    // A one-hit swarmer dies without a ring and without sparks.
    await page.waitForFunction(() => {
      const fx = window.__arena.state?.fx;
      return fx && fx.sparks + fx.rings + fx.muzzle === 0;
    });
    await control(page, 'spawnFoe', 'Swarmer', 400, 150);
    expect(await control(page, 'hitFoes', 999)).toMatchObject({ sparks: 0, rings: 0 });
    expect(await page.evaluate(() => window.__arena.state.fx.peak)).toBeGreaterThanOrEqual(3);
  });

  test(`a shot shows a muzzle flash on ${renderer}`, async ({ page }) => {
    await start(page, renderer, 'high');
    await control(page, 'input', { fire: true });
    await page.waitForFunction(() => window.__arena.state?.fx.muzzle > 0);
    expect(await page.evaluate(() => window.__arena.state.fx.muzzle)).toBeLessThanOrEqual(2);
    await control(page, 'input', null);
  });

  test(`low quality draws none of it on ${renderer}`, async ({ page }) => {
    await start(page, renderer, 'low');
    await control(page, 'spawnFoe', 'Tank', 400, 150);
    expect(await control(page, 'hitFoes', 1)).toMatchObject({ sparks: 0, rings: 0 });
    expect(await control(page, 'hitFoes', 999)).toMatchObject({ sparks: 0, rings: 0 });
    await control(page, 'input', { fire: true });
    await waitSteps(page, 20);
    await control(page, 'input', null);
    expect(await page.evaluate(() => window.__arena.state.fx)).toEqual({
      muzzle: 0,
      sparks: 0,
      rings: 0,
      peak: 0,
    });
  });
}
