import { writeFileSync } from 'node:fs';
import { E2E_QUERY, expect, test, waitForHook } from './fixtures.js';

// AF-0139: one Boomerang throw used to damage a non-boss enemy on every physics
// step it overlapped, so a Tank (8 hp) died in one pass. Real physics here: a
// throw at a Tank and at a line of swarmers, counting damage calls per enemy.
// AF0139_OUT=<prefix> also dumps the measurements as <prefix>.<tank|swarm>.json (for the PR report).

const control = (page, name, ...args) =>
  page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);

async function measure(page, stage, waitMs) {
  await page.goto(E2E_QUERY);
  await waitForHook(page);
  await control(page, 'startRun', {
    loadout: { weapons: ['boomerang'], mods: [] },
    startWave: 1,
  });
  await page.waitForFunction(() => window.__arena.state?.player);
  await control(page, 'holdSpawns');
  await control(page, 'placePlayer', 150, 300);
  expect(await control(page, 'stageThrow', stage)).toBe(true);
  // Keep the player alive while the throw plays out.
  const end = Date.now() + waitMs;
  while (Date.now() < end) {
    await control(page, 'refillPlayerHp');
    await page.waitForTimeout(200);
  }
  return control(page, 'throwReport');
}

const dump = (key, value) => {
  if (process.env.AF0139_OUT) {
    writeFileSync(`${process.env.AF0139_OUT}.${key}.json`, JSON.stringify(value, null, 2));
  }
};

test.describe('boomerang re-hit gap', () => {
  test('one throw no longer kills a Tank in one pass', async ({ page }) => {
    test.setTimeout(60_000);
    const r = await measure(page, { type: 'Tank', count: 1, dist: 250 }, 5000);
    dump('tank', r);
    // Tank is 8 hp. Each pass lands at most one hit per 120 ms of overlap.
    expect(r.hits[0]).toBeGreaterThan(0);
    expect(r.hits[0]).toBeLessThanOrEqual(4);
    expect(r.hp[0]).toBeGreaterThan(0);
  });

  test('a line of swarmers is hit by the throw', async ({ page }) => {
    test.setTimeout(60_000);
    const r = await measure(page, { type: 'Swarmer', count: 8, dist: 110, gap: 24 }, 5000);
    dump('swarm', r);
    expect(r.hits.some((n) => n >= 1)).toBe(true);
  });
});
