import { CFG } from '../src/config.js';
import { BASE_QUERY, expect, test, waitForHook, waitSteps } from './fixtures.js';

// AF-0367: bouncing shell casings. One per trigger pull (not per pellet; a burst salvo
// gives one per shot), none for the laser, beam, plasma and boomerang, capped under rapid
// fire, trimmed on Low and with reduce effects, cleaned up after its life, on Canvas and
// WebGL. `quality=high` is forced for the full look (Canvas is Low under Auto).

const control = (page, name, ...args) =>
  page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);
const shells = (page) => page.evaluate(() => window.__arena.state.shellFx);
const shotsFired = (page) => page.evaluate(() => window.__arena.state.shotsFired);

async function start(page, renderer, quality, extra = '') {
  await page.goto(`${BASE_QUERY}&renderer=${renderer}&quality=${quality}${extra}`);
  await waitForHook(page);
  await begin(page, 'pistol');
}

// Starts a fresh run and waits for the NEW scene: its `sceneId` is higher than the
// old scene's, so a pull can never land on the scene that is about to be replaced.
async function begin(page, weapon) {
  const before = await page.evaluate(() => window.__arena.state?.shellFx?.sceneId ?? 0);
  await control(page, 'startRun', {
    startWave: 1,
    loadout: { weapons: [weapon, null], mods: [null, null] },
  });
  await page.waitForFunction(
    ([w, id]) =>
      window.__arena.state?.player?.weapon === w && window.__arena.state.shellFx.sceneId > id,
    [weapon, before],
  );
  await control(page, 'holdSpawns');
  await control(page, 'clearEnemies');
}

// Bullets per trigger pull for each weapon that fires plain bullets.
const PELLETS = { pistol: 1, burst: 1, shotgun: 6, spread: 3, rapid: 1, 'twin-pulse': 2 };

for (const renderer of ['canvas', 'webgl']) {
  test(`each weapon ejects one casing per pull, or none for the energy ones, on ${renderer}`, async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await start(page, renderer, 'high');
    for (const [weapon, pellets] of Object.entries(PELLETS)) {
      await begin(page, weapon);
      // Direct pulls: one call is one pull however many pellets it fires.
      await control(page, 'fireShots', 1);
      const one = await shells(page);
      expect(one.ejected, `${weapon} direct`).toBe(1);
      expect(one.items[0].weapon).toBe(weapon);

      // The real trigger: hold it for a moment, release, let a burst salvo finish.
      await begin(page, weapon);
      await control(page, 'input', { fire: true, aim: 0 });
      await page.waitForFunction((n) => window.__arena.state?.shotsFired >= n, pellets * 2);
      await control(page, 'input', { fire: false });
      await waitSteps(page, 30); // a burst salvo (3 shots, 100 ms apart) is over
      const fired = await shotsFired(page);
      const real = await shells(page);
      expect(real.ejected, `${weapon} real trigger`).toBeGreaterThanOrEqual(2);
      expect(real.ejected * pellets, `${weapon} pellets ${fired}`).toBe(fired);
      await control(page, 'input', null);
    }
    for (const weapon of ['sniper', 'beam', 'plasma', 'boomerang']) {
      await begin(page, weapon);
      await control(page, 'input', { fire: true, aim: 0 });
      await waitSteps(page, 45);
      await control(page, 'input', { fire: false });
      const none = await shells(page);
      expect(none.ejected, weapon).toBe(0);
      expect(none.live, weapon).toBe(0);
      await control(page, 'input', null);
    }
  });

  test(`a casing hops, settles, fades, is flat and sits under the coins on ${renderer}`, async ({
    page,
  }) => {
    await start(page, renderer, 'high');
    await control(page, 'fireShots', 1);
    const first = (await shells(page)).items[0];
    expect(first.color).toBe(CFG.shell.color);
    expect(first.w).toBeGreaterThan(first.h);
    expect(first.scale).toBe(1); // sized by geometry, so the 1 px edge is not scaled up
    expect(first.drawnW).toBe(first.w);
    expect((await shells(page)).depth).toBeLessThan(0); // coins are depth 0
    expect((await shells(page)).depth).toBeGreaterThan(CFG.splat.depth);
    await page.waitForFunction(() => window.__arena.state.shellFx.items[0]?.bounces >= 1, null, {
      timeout: 5000,
    });
    await page.waitForFunction(() => window.__arena.state.shellFx.items[0]?.rest === true, null, {
      timeout: 5000,
    });
    const rest = (await shells(page)).items[0];
    expect(rest.z).toBe(0);
    await page.waitForFunction(() => window.__arena.state.shellFx.items[0]?.alpha < 0.9, null, {
      timeout: 6000,
    });
    await page.waitForFunction(() => window.__arena.state.shellFx.live === 0, null, {
      timeout: 5000,
    });
    const end = await shells(page);
    expect(end.live).toBe(0);
    expect(end.peak).toBe(1);
  });

  test(`rapid fire stays under the cap and cleans up on ${renderer}`, async ({ page }) => {
    await start(page, renderer, 'high');
    await begin(page, 'rapid');
    // Thirty pulls on one frame, then a held trigger.
    await control(page, 'fireShots', 30);
    await control(page, 'input', { fire: true, aim: 0 });
    await waitSteps(page, 90);
    await control(page, 'input', { fire: false });
    const f = await shells(page);
    expect(f.ejected).toBeGreaterThan(CFG.shell.maxShells);
    expect(f.peak).toBeLessThanOrEqual(CFG.shell.maxShells);
    expect(f.live).toBeLessThanOrEqual(CFG.shell.maxShells);
    await page.waitForFunction(() => window.__arena.state.shellFx.live === 0, null, {
      timeout: 8000,
    });
    await control(page, 'input', null);
  });

  test(`Low keeps a few and reduce effects keeps them calm on ${renderer}`, async ({ page }) => {
    await start(page, renderer, 'low');
    await control(page, 'fireShots', 30);
    const low = await shells(page);
    expect(low.live).toBe(CFG.shell.low.maxShells);
    expect(low.peak).toBeLessThanOrEqual(CFG.shell.low.maxShells);

    await start(page, renderer, 'high', '&reduceEffects=1');
    await control(page, 'fireShots', 30);
    const reduced = await shells(page);
    expect(reduced.live).toBe(CFG.shell.reduced.maxShells);
    await page.waitForFunction(
      () => window.__arena.state.shellFx.items.every((i) => i.rest === true),
      null,
      { timeout: 5000 },
    );
    const landed = await shells(page);
    for (const item of landed.items) expect(item.bounces).toBe(0);
  });
}
