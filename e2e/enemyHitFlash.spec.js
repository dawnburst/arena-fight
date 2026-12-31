import { CFG } from '../src/config.js';
import { BASE_QUERY, expect, test, waitForHook } from './fixtures.js';

// AF-0339: a non-lethal hit on a non-boss enemy draws a light silhouette fill (a
// white multiply tint is the identity, so the old flash was invisible). It is rate
// limited per enemy, skipped in windups and with reduce effects, and the shielded
// front-block flash is unchanged. Each hit and the read of the tint run in one page
// call, so no timing is involved.

const FLASH = CFG.hitFx.enemyFlash;
const control = (page, name, ...args) =>
  page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);

async function start(page, renderer, extra = '', run = {}) {
  await page.goto(`${BASE_QUERY}&renderer=${renderer}${extra}`);
  await waitForHook(page);
  await control(page, 'startRun', { startWave: 1, ...run });
  await page.waitForFunction(() => window.__arena.state?.player);
  await control(page, 'holdSpawns');
  await control(page, 'clearEnemies');
}

// Hits the staged enemies and reads their tint in the same task.
const hitAndRead = (page, amount = 1) =>
  page.evaluate((a) => {
    window.__arena.control.hitFoes(a);
    const [foe] = window.__arena.control.foes();
    return foe ? { tint: foe.tint >>> 0, fill: foe.fill } : null;
  }, amount);

for (const renderer of ['canvas', 'webgl']) {
  test.describe(`enemy hit flash on ${renderer}`, () => {
    test('a hit fills a tank with the flash colour', async ({ page }) => {
      await start(page, renderer);
      await control(page, 'spawnFoe', 'Tank', 400, 260);
      expect(await hitAndRead(page)).toEqual({ tint: FLASH.color, fill: true });
    });

    test('the fill ends after durationMs and a re-hit does not restart it', async ({ page }) => {
      await start(page, renderer);
      await control(page, 'spawnFoe', 'Tank', 400, 260);
      expect((await hitAndRead(page)).fill).toBe(true);
      await page.waitForTimeout(FLASH.durationMs + 120);
      const after = await page.evaluate(() => window.__arena.control.foes()[0]);
      expect(after.fill).toBe(false);
      // Inside the interval: a second hit does not flash again.
      expect((await hitAndRead(page)).fill).toBe(false);
    });

    test('no flash during a windup', async ({ page }) => {
      await start(page, renderer);
      for (const type of ['Firecaster', 'Dasher', 'Teleporter', 'Bomber']) {
        await control(page, 'clearEnemies');
        await control(page, 'spawnFoe', type, 400, 260, { windup: true });
        const read = await page.evaluate(() => {
          const before = window.__arena.control.foes()[0];
          window.__arena.control.hitFoes(0.01);
          const [foe] = window.__arena.control.foes();
          return { before: before.tint >>> 0, tint: foe.tint >>> 0, fill: foe.fill };
        });
        expect(read.fill, type).toBe(false);
        expect(read.tint, type).toBe(read.before);
      }
    });

    test('no flash with reduce effects', async ({ page }) => {
      await start(page, renderer, '&reduceEffects=1');
      await control(page, 'spawnFoe', 'Tank', 400, 260);
      const read = await hitAndRead(page);
      expect(read.fill).toBe(false);
      // Nothing is drawn at all: the tint stays white (identity).
      expect(read.tint).toBe(0xffffff);
      expect(await control(page, 'drainEvents')).not.toContainEqual(
        expect.objectContaining({ type: 'hitFlash' }),
      );
    });

    test('the shielded front-block flash is unchanged', async ({ page }) => {
      await start(page, renderer);
      // Player west of the foe: the hit (from the west) lands on its front.
      await control(page, 'holdPlayerAt', 100, 260);
      await control(page, 'spawnFoe', 'Shielded', 400, 260);
      await page.waitForTimeout(400);
      expect(await hitAndRead(page, 1)).toEqual({ tint: 0xb0bec5, fill: false });
    });

    test('Beam fire for 2 s: capped flashes, never a long fill', async ({ page }) => {
      await start(page, renderer, '', { loadout: { weapons: ['beam'], mods: [] } });
      await control(page, 'holdPlayerAt', 100, 260);
      // A tank that outlives the stream; the hit path stays the real one.
      await control(page, 'spawnFoe', 'Tank', 400, 260, { hp: 100000 });
      await page.evaluate(() => {
        window.__arenaFill = { longest: 0, last: null, stop: false };
        const tick = (t) => {
          const [foe] = window.__arena.control.foes();
          const f = window.__arenaFill;
          if (foe?.fill) {
            if (f.last === null) f.last = t;
            f.longest = Math.max(f.longest, t - f.last);
          } else f.last = null;
          if (!f.stop) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await control(page, 'drainEvents');
      await control(page, 'input', { aim: 0, fire: true });
      await page.waitForTimeout(2000);
      await control(page, 'input', null);
      const fill = await page.evaluate(() => {
        window.__arenaFill.stop = true;
        return window.__arenaFill;
      });
      const events = (await control(page, 'drainEvents')).filter((e) => e.type === 'hitFlash');
      expect(events.length).toBeGreaterThanOrEqual(3);
      expect(events.length).toBeLessThanOrEqual(Math.ceil(2000 / FLASH.minIntervalMs));
      for (let i = 1; i < events.length; i++) {
        expect(events[i].t - events[i - 1].t).toBeGreaterThanOrEqual(FLASH.minIntervalMs - 1);
      }
      // Wall-clock sampling at 60 Hz against a 30 fps loop: one step of slack.
      expect(fill.longest).toBeLessThanOrEqual(FLASH.durationMs + 70);
    });
  });
}
