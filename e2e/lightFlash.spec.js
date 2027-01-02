import { BASE_QUERY, expect, test, waitForHook } from './fixtures.js';

// AF-0365: light flashes. Shots and a blast start a soft glow, the glow is bounded,
// rate-limited to 3 a second and cleans up, on Canvas and WebGL. `quality=high` is
// forced (Canvas is Low under Auto, and Low has no glow).

const control = (page, name, ...args) =>
  page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);
const light = (page) => page.evaluate(() => window.__arena.state.lightFx);

async function start(page, renderer, quality, extra = '') {
  await page.goto(`${BASE_QUERY}&renderer=${renderer}&quality=${quality}${extra}`);
  await waitForHook(page);
  await control(page, 'startRun', { startWave: 1 });
  await page.waitForFunction(() => window.__arena.state?.player);
  await control(page, 'holdSpawns');
  await control(page, 'clearEnemies');
}

const gone = (page) =>
  page.waitForFunction(() => window.__arena.state.lightFx.live === 0, null, { timeout: 5000 });

for (const renderer of ['canvas', 'webgl']) {
  test(`shots and a blast glow, bounded and rate-limited, and it cleans up on ${renderer}`, async ({
    page,
  }) => {
    await start(page, renderer, 'high');
    // Ten shots in one call: only the shot slots may start a glow.
    await control(page, 'fireShots', 10);
    const shots = await light(page);
    expect(shots.started).toBe(2);
    expect(shots.denied).toBe(8);
    expect(shots.live).toBeLessThanOrEqual(shots.started);
    // A blast takes the slot kept for it, a second blast in the same second is refused.
    await control(page, 'spawnFoe', 'Bomber', 400, 150);
    await control(page, 'spawnFoe', 'Bomber', 200, 150);
    await control(page, 'hitFoes', 999);
    const blast = await light(page);
    expect(blast.started).toBe(3);
    expect(blast.inWindow).toBeLessThanOrEqual(3);
    expect(blast.peak).toBeLessThanOrEqual(4);
    expect(blast.maxRadius).toBeLessThanOrEqual(130);
    await gone(page);
    expect((await light(page)).live).toBe(0);
  });

  test(`Low quality and reduce effects on ${renderer}`, async ({ page }) => {
    await start(page, renderer, 'low');
    await control(page, 'fireShots', 5);
    await control(page, 'spawnFoe', 'Bomber', 400, 150);
    await control(page, 'hitFoes', 999);
    expect((await light(page)).started).toBe(0);

    await start(page, renderer, 'high', '&reduceEffects=1');
    await control(page, 'fireShots', 5);
    expect((await light(page)).started).toBe(0);
    await control(page, 'spawnFoe', 'Bomber', 400, 150);
    await control(page, 'hitFoes', 999);
    expect((await light(page)).started).toBe(1);
    await gone(page);
  });
}
