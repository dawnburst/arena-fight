import { BASE_QUERY, expect, test, waitForHook, waitSteps } from './fixtures.js';

// AF-0162 / AF-0016: the Sniper's hitscan laser counts a weak-point hit on the first
// node along the beam (x1.3 laser multiplier, shield bypassed), and its hit spark is drawn on the
// boss at the hit point, never on the player. The `laserAtNode` hook fires the real
// fireLaser; the numbers are read in the same page call, so no timing is involved.

const control = (page, name, ...args) =>
  page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);

async function start(page, renderer) {
  await page.goto(`${BASE_QUERY}&renderer=${renderer}&quality=high&seed=7`);
  await waitForHook(page);
  await control(page, 'startRun', {
    startWave: 10,
    loadout: { weapons: ['sniper', null], mods: [null, null] },
  });
  await page.waitForFunction(() => window.__arena.state?.boss, null, { timeout: 30_000 });
  await control(page, 'setPlayerHp', 99);
  await waitSteps(page, 3);
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

for (const renderer of ['canvas', 'webgl']) {
  test(`sniper laser weak hit and boss-side spark on ${renderer}`, async ({ page }) => {
    await start(page, renderer);

    // Through a node: x1.3 on hp (3 damage -> 3.9), the shield pool untouched.
    const weak = await control(page, 'laserAtNode', 0);
    expect(weak.after.shieldUp).toBe(true);
    expect(weak.after.shield).toBe(weak.before.shield);
    expect(weak.after.hp).toBeCloseTo(weak.before.hp - 3 * 1.3, 6);
    expect(weak.bossFx.lastSpark.kind).toBe('weak');
    expect(weak.bossFx.markerText).toEqual(['x1.3']);
    // The spark sits on the boss (on the node), far from the player.
    const spark = weak.bossFx.lastSpark;
    expect(dist(spark, weak.boss)).toBeLessThanOrEqual(66.5);
    expect(dist(spark, weak.node)).toBeLessThanOrEqual(8 + 0.5);
    expect(dist(spark, weak.player)).toBeGreaterThan(150);
  });

  test(`sniper laser that misses every node hits the shield, spark on the boss on ${renderer}`, async ({
    page,
  }) => {
    await start(page, renderer);
    const body = await control(page, 'laserAtNode', 20);
    expect(body.after.shield).toBe(body.before.shield - 3);
    expect(body.after.hp).toBe(body.before.hp);
    expect(body.bossFx.lastSpark.kind).toBe('shield');
    expect(dist(body.bossFx.lastSpark, body.boss)).toBeLessThanOrEqual(66 + 0.5);
    expect(dist(body.bossFx.lastSpark, body.player)).toBeGreaterThan(150);
  });

  test(`sniper laser through a far-side node does not weak-hit on ${renderer}`, async ({
    page,
  }) => {
    await start(page, renderer);
    // Shot from the opposite side of the boss: the beam crosses the body and the
    // node behind its centre, which the near-side rule leaves out.
    const far = await control(page, 'laserAtNode', 0, true);
    expect(far.after.shield).toBe(far.before.shield - 3);
    expect(far.after.hp).toBe(far.before.hp);
    expect(far.bossFx.lastSpark.kind).toBe('shield');
  });
}
