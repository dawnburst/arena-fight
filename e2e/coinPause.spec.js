import { expect, test } from './fixtures.js';

// AF-0156: kill-drop coin lifetime counts live frames only, so a pause does not
// delete the coins on the floor.

const run = (game, fn, arg) => game.page.evaluate(fn, arg);
const sleep = (game, ms) => game.page.waitForTimeout(ms);
const coinCount = (game) => run(game, () => window.__arena.state.coins?.length ?? 0);
// Real ms until the coin count reaches 0, measured in the page.
const msUntilGone = (game) =>
  run(
    game,
    () =>
      new Promise((res) => {
        const t0 = performance.now();
        const f = () => {
          if (window.__arena.state.coins.length === 0) res(performance.now() - t0);
          else setTimeout(f, 20);
        };
        f();
      }),
  );
const togglePause = (game) => run(game, () => window.__arena.control.togglePause());

async function setup(game) {
  await run(game, () => window.__arena.control.startRun({ startWave: 1 }));
  await game.waitForScene('GameScene');
  await sleep(game, 500);
  await run(game, () => {
    const c = window.__arena.control;
    c.clearEnemies();
    c.placePlayer(100, 100);
    c.spawnProbeCoin('small', 650, 480);
  });
}

test.describe('coin lifetime vs pause', () => {
  test('a small coin survives a 6 s pause', async ({ game }) => {
    test.setTimeout(60_000);
    await setup(game);
    await sleep(game, 300);
    expect(await coinCount(game)).toBe(1);
    await togglePause(game);
    await sleep(game, 6000);
    await togglePause(game);
    await sleep(game, 300);
    expect(await coinCount(game)).toBe(1);
  });

  test('unpaused, the coin still despawns at its lifetime', async ({ game }) => {
    test.setTimeout(60_000);
    await setup(game);
    // CFG.coin.lifetimeMs is 5000; generous CI tolerance.
    const ms = await msUntilGone(game);
    expect(ms).toBeGreaterThan(4500);
    expect(ms).toBeLessThan(15_000); // frames over 100 ms are clamped, so load only stretches it
  });

  test('after a pause the coin despawns about its remaining life after resume', async ({
    game,
  }) => {
    test.setTimeout(60_000);
    await setup(game);
    await sleep(game, 4000); // about 1 s of life left
    await togglePause(game);
    await sleep(game, 6000);
    await togglePause(game);
    // Not gone at once, and not a fresh 5 s: the remainder is about 1 s.
    const ms = await msUntilGone(game);
    expect(ms).toBeGreaterThan(300);
    expect(ms).toBeLessThan(4500);
  });

  test('a big boss coin never expires, with or without a pause', async ({ game }) => {
    test.setTimeout(60_000);
    await run(game, () => window.__arena.control.startRun({ startWave: 1 }));
    await game.waitForScene('GameScene');
    await sleep(game, 500);
    await run(game, () => {
      const c = window.__arena.control;
      c.clearEnemies();
      c.placePlayer(100, 100);
      c.spawnProbeCoin('big', 650, 480);
    });
    await sleep(game, 6000);
    expect(await coinCount(game)).toBe(1);
    await togglePause(game);
    await sleep(game, 2000);
    await togglePause(game);
    await sleep(game, 300);
    expect(await coinCount(game)).toBe(1);
  });
});
