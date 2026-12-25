import { installHarnessRuntime } from '../scripts/play/lib/runtime.js';
import { expect, RENDERER_PARAM, test } from './fixtures.js';

// Exercises the play-harness surface of the e2e hook (docs/autodev/DESIGN.md §5):
// seeded runs, the fake clock, bot input, the gameplay snapshot and the event
// buffer. Runs uncapped (no `fps=30`), like the play harness sessions it covers.
// Uses Playwright's clock so game time advances faster than real time.

// AF-0037: asset loading and scene creation take real time, so the setup
// helpers give up on a real-time deadline, not a count of fake-clock steps. The
// fake clock still advances in deterministic runFor(50) steps; the short real
// yield between steps lets the page make loading progress under load.
const SETUP_DEADLINE_MS = 30_000;
const SETUP_YIELD_MS = 20;

async function advanceUntil(page, what, done) {
  const start = Date.now();
  let steps = 0;
  while (Date.now() - start < SETUP_DEADLINE_MS) {
    await page.clock.runFor(50);
    steps++;
    if (await page.evaluate(done)) return;
    await new Promise((r) => setTimeout(r, SETUP_YIELD_MS));
  }
  const info = await page
    .evaluate(() => ({
      scenes: window.__arena?.activeSceneKeys,
      errors: window.__arena?.errors,
    }))
    .catch((e) => ({ evaluateFailed: String(e) }));
  throw new Error(
    `${what} after ${Date.now() - start} ms real time, ${steps} fake steps of 50 ms; ` +
      `activeSceneKeys=${JSON.stringify(info.scenes)} errors=${JSON.stringify(info.errors)}` +
      (info.evaluateFailed ? ` (${info.evaluateFailed})` : ''),
  );
}

async function boot(page, query) {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  // A forced renderer goes last, so a query's own `renderer=headless` wins.
  await page.goto(`?e2e=1&${query}${RENDERER_PARAM}`);
  await advanceUntil(page, 'game did not boot', () => window.__arena?.activeSceneKeys?.length > 0);
}

async function startRun(page, opts) {
  await page.evaluate((o) => window.__arena.control.startRun(o), opts);
  await advanceUntil(page, 'run did not start', () => !!window.__arena.state);
}

// In-page bot: aim at and back away from the nearest enemy, always firing.
async function installBot(page) {
  await page.evaluate(() => {
    setInterval(() => {
      const s = window.__arena.state;
      if (!s || s.gameOver) return;
      const e = s.enemies[0];
      if (!e) {
        window.__arena.control.input({ moveX: 0, moveY: 0, aim: null, fire: false });
        return;
      }
      const dx = e.x - s.player.x;
      const dy = e.y - s.player.y;
      const d = Math.hypot(dx, dy) || 1;
      const flee = d < 160;
      window.__arena.control.input({
        moveX: flee ? -dx / d : 0,
        moveY: flee ? -dy / d : 0,
        aim: Math.atan2(dy, dx),
        fire: true,
      });
    }, 50);
  });
}

test.describe('play harness hook', () => {
  test('bot input drives a seeded run and events are recorded', async ({ page }) => {
    test.setTimeout(120_000);
    await boot(page, 'seed=7&renderer=headless');
    expect(await page.evaluate(() => window.__arena.seed)).toBe(7);

    await startRun(page, { loadout: { weapons: ['spread', null], mods: [null, null] } });
    await installBot(page);
    await page.clock.runFor(20_000);

    const state = await page.evaluate(() => window.__arena.state);
    expect(state.player.weapon).toBe('spread');
    expect(state.wave).toBeGreaterThanOrEqual(2);
    expect(state.score).toBeGreaterThan(0);
    expect(state).toHaveProperty('player.hp');
    expect(Array.isArray(state.enemies)).toBe(true);

    const events = await page.evaluate(() => window.__arena.control.drainEvents());
    const types = new Set(events.map((e) => e.type));
    expect(types.has('waveStart')).toBe(true);
    expect(types.has('kill')).toBe(true);
    // Drained: a second read is empty until new events happen.
    expect(await page.evaluate(() => window.__arena.control.drainEvents())).toEqual([]);
    expect(await page.evaluate(() => window.__arena.errors)).toEqual([]);
    expect(await page.evaluate(() => window.__arena.activeSceneKeys)).toEqual(['GameScene']);
  });

  test('startRun can begin at a boss wave and the snapshot reports the boss', async ({ page }) => {
    test.setTimeout(120_000);
    await boot(page, 'seed=3&renderer=headless');
    await startRun(page, { startWave: 10 });
    // The boss materializes after its shadow telegraph; poll in game time.
    let state = null;
    for (let i = 0; i < 40 && !state?.boss; i++) {
      await page.clock.runFor(250);
      state = await page.evaluate(() => window.__arena.state);
    }
    expect(state.wave).toBe(10);
    expect(state.bossWave).toBe(true);
    expect(state.boss).not.toBeNull();
    expect(state.boss.hp).toBeGreaterThan(0);
  });

  test('jumpToWave works in e2e mode (production build)', async ({ page }) => {
    test.setTimeout(120_000);
    await boot(page, 'seed=1&renderer=headless');
    await startRun(page, {});
    expect(await page.evaluate(() => window.__arena.control.jumpToWave(5))).toBe(true);
    await page.clock.runFor(500);
    expect(await page.evaluate(() => window.__arena.state.wave)).toBe(5);
  });

  // AF-0032: a rendered harness run must still be in GameScene when the death
  // shot is taken (the 400 ms game-over delay would otherwise switch to the menu
  // within the 1000 ms chunk that recorded the death).
  test('rendered runtime freezes the death frame before the menu switch', async ({ page }) => {
    test.setTimeout(120_000);
    await boot(page, 'seed=5');
    await startRun(page, { startWave: 30 });
    await page.evaluate(installHarnessRuntime, { bot: 'idle', rendered: true });
    let dead = false;
    for (let i = 0; i < 120 && !dead; i++) {
      await page.clock.runFor(1000);
      dead = await page.evaluate(() => window.__harness.last?.gameOver === true);
    }
    expect(dead).toBe(true);
    // The moment the death shot is taken, and a chunk later.
    expect(await page.evaluate(() => window.__arena.activeSceneKeys)).toEqual(['GameScene']);
    await page.clock.runFor(1000);
    expect(await page.evaluate(() => window.__arena.activeSceneKeys)).toEqual(['GameScene']);
  });
});
