import { E2E_QUERY, expect, test, waitForHook } from './fixtures.js';

// AF-0318: seven weapons reuse laser.wav at their own rate and volume. The game
// records a `weaponSfx` test event where it calls playSfx, so the key, rate, level
// and the count per trigger pull are read without listening.

const control = (page, name, ...args) =>
  page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);

const EXPECTED = {
  pistol: { rate: 1.5, volume: 0.16, shots: 1 },
  burst: { rate: 1.65, volume: 0.15, shots: 3 },
  shotgun: { rate: 0.6, volume: 0.34, shots: 1 },
  spread: { rate: 1.15, volume: 0.2, shots: 1 },
  rapid: { rate: 1.85, volume: 0.09, shots: 1 },
  boomerang: { rate: 0.75, volume: 0.24, shots: 1 },
  'twin-pulse': { rate: 1.3, volume: 0.18, shots: 1 },
};

for (const [id, want] of Object.entries(EXPECTED)) {
  test(`${id} plays laser at rate ${want.rate} and level ${want.volume}, ${want.shots} per pull`, async ({
    page,
  }) => {
    await page.goto(E2E_QUERY);
    await waitForHook(page);
    await control(page, 'startRun', { loadout: { weapons: [id, null], mods: [] }, startWave: 1 });
    await page.waitForFunction(() => window.__arena.state?.player);
    await control(page, 'holdSpawns');
    await control(page, 'clearEnemies');
    await control(page, 'drainEvents');

    // Hold fire until the first shot sounds, then release in the same frame.
    await control(page, 'input', { fire: true, aim: 0 });
    await page.waitForFunction(() => {
      const hit = window.__arena.control.drainEvents().find((e) => e.type === 'weaponSfx');
      if (hit) window.__first = hit;
      return !!hit;
    });
    await control(page, 'input', { fire: false, aim: 0 });
    // A burst salvo finishes on its own (3 shots, 100 ms apart); a single shot does not.
    await page.waitForTimeout(400);
    const events = await page.evaluate(() => [
      window.__first,
      ...window.__arena.control.drainEvents().filter((e) => e.type === 'weaponSfx'),
    ]);

    expect(events.length).toBeGreaterThanOrEqual(want.shots);
    expect(events.length).toBeLessThanOrEqual(want.shots + (id === 'rapid' ? 1 : 0));
    for (const e of events) {
      expect(e.weapon).toBe(id);
      expect(e.key).toBe('laser');
      expect(e.rate).toBe(want.rate);
      expect(e.volume).toBeCloseTo(want.volume, 6);
    }
    // Multi-bullet weapons still fire all their bullets for that one sound.
    if (['shotgun', 'spread', 'twin-pulse'].includes(id))
      expect(events[0].bullets).toBeGreaterThan(1);
  });
}

for (const id of ['sniper', 'beam', 'plasma']) {
  test(`${id} does not use the new weapon sound table`, async ({ page }) => {
    await page.goto(E2E_QUERY);
    await waitForHook(page);
    await control(page, 'startRun', { loadout: { weapons: [id, null], mods: [] }, startWave: 1 });
    await page.waitForFunction(() => window.__arena.state?.player);
    await control(page, 'holdSpawns');
    await control(page, 'clearEnemies');
    await control(page, 'drainEvents');
    await control(page, 'input', { fire: true, aim: 0 });
    await page.waitForTimeout(1200);
    await control(page, 'input', { fire: false, aim: 0 });
    const events = await control(page, 'drainEvents');
    expect(events.filter((e) => e.type === 'weaponSfx')).toEqual([]);
  });
}
