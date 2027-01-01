import { expect, test } from './fixtures.js';

// AF-0285: the infinite pulse tweens of enemy shots and big coins must end with
// their target. Phaser never removes a tween whose target was destroyed, so
// orphans piled up during a run (744 by wave 30).

const ctl = (game, fn, ...args) =>
  game.page.evaluate(([f, a]) => window.__arena.control[f](...a), [fn, args]);
const audit = (game) => ctl(game, 'tweenAudit');
const frames = (game, ms = 400) => game.page.waitForTimeout(ms); // >= 5 frames at 30 fps

test.describe('pulse tweens end with their target', () => {
  test('shots and big coins leave no tween behind on any destroy path', async ({ game }) => {
    test.setTimeout(90_000);
    await game.page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
    await game.waitForScene('GameScene');
    await ctl(game, 'holdSpawns');
    await ctl(game, 'clearEnemies');
    await ctl(game, 'setPlayerHp', 9999);
    await frames(game);
    const base = await audit(game);

    // 50 shots: 20 expire, 10 hit the player, 10 cleared as boss projectiles,
    // 10 removed by a wave jump (wave clear / restart).
    await ctl(game, 'spawnLeakShots', 20, { lifetimeMs: 100 });
    await ctl(game, 'spawnLeakShots', 10, { atPlayer: true });
    await frames(game);
    await ctl(game, 'spawnLeakShots', 10);
    await ctl(game, 'clearBossShots');
    // 20 big coins: 10 collected, 10 timing out.
    await ctl(game, 'spawnLeakCoins', 10, { atPlayer: true });
    await ctl(game, 'spawnLeakCoins', 10, { lifeMs: 50 });
    await frames(game, 800);
    await ctl(game, 'spawnLeakShots', 10);
    await ctl(game, 'jumpToWave', 2);
    await frames(game, 800);

    const end = await audit(game);
    expect(end.infiniteOrphans, end.kinds.join()).toBe(0);
    expect(end.shots).toBe(0);
    expect(end.coins).toBe(0);
    // Back at the pre-spawn count (allowing for a few live wave tweens).
    expect(end.total - base.total).toBeLessThanOrEqual(5);
  });
});
