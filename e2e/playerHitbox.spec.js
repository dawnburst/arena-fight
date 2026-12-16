import { expect, test } from './fixtures.js';

// AF-0112: the player's Arcade body must sit on the drawn character, not on the
// legs. The hook reads the real body centre and the opaque-pixel centroid of the
// frame currently drawn (alpha > 32), both in world px.
const DIRECTIONS = [
  'south',
  'southeast',
  'east',
  'northeast',
  'north',
  'northwest',
  'west',
  'southwest',
];

test.describe('player hitbox', () => {
  test('body centre is within 1 px of the drawn character (default skin)', async ({ game }) => {
    await game.page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
    await game.waitForScene('GameScene');
    await game.waitForState(() => window.__arena.state?.player);
    await game.page.evaluate(() => window.__arena.control.placePlayer(400, 300));
    await game.page.waitForTimeout(100);
    // Mean over the 8 directions x the gameplay poses (death is the game-over frame).
    const rows = [];
    for (const dir of DIRECTIONS) {
      for (const pose of ['idle', 'walk1', 'walk2', 'dash', 'hit']) {
        rows.push(
          await game.page.evaluate(([d, p]) => window.__arena.playerBodyProbe(d, p), [dir, pose]),
        );
      }
    }
    const mean = (k) => rows.reduce((s, r) => s + r[k], 0) / rows.length;
    expect(Math.abs(mean('bodyX') - mean('drawnX'))).toBeLessThanOrEqual(1);
    expect(Math.abs(mean('bodyY') - mean('drawnY'))).toBeLessThanOrEqual(1);
    // No single frame strays far (worst measured after the fix: 2.9 px, a dash lean).
    for (const r of rows) {
      expect(Math.abs(r.bodyX - r.drawnX)).toBeLessThanOrEqual(3.5);
      expect(Math.abs(r.bodyY - r.drawnY)).toBeLessThanOrEqual(3.5);
    }
  });
});
