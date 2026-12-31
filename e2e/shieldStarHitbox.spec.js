import { expect, test } from './fixtures.js';

// AF-0249: the gold-star pickup's drawn centre must sit on its Arcade body
// (polygon points are drawn minus displayOrigin, so a centred point list used
// to draw the art up-left of the hitbox, and orbit it while rotating/pulsing).
async function startRun(game) {
  await game.page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
  await game.waitForScene('GameScene');
  await game.waitForState(() => window.__arena.state?.player);
}

const probe = (game, ...args) =>
  game.page.evaluate((a) => window.__arena.control.probeShieldStar(...a), args);

test.describe('shield star hitbox', () => {
  for (const [angle, scale] of [
    [0, 1],
    [90, 1],
    [37, 0.9],
    [200, 1.15],
  ]) {
    test(`drawn centre is on the body at angle ${angle}, scale ${scale}`, async ({ game }) => {
      await startRun(game);
      await game.page.evaluate(() => window.__arena.control.holdSpawns());
      const m = await probe(game, 400, 300, angle, scale);
      expect(Math.abs(m.drawnX - m.bodyX)).toBeLessThanOrEqual(1);
      expect(Math.abs(m.drawnY - m.bodyY)).toBeLessThanOrEqual(1);
      expect(Math.abs(m.boundsX - m.bodyX)).toBeLessThanOrEqual(1);
      expect(Math.abs(m.boundsY - m.bodyY)).toBeLessThanOrEqual(1);
      // The rotate/scale pivot is the spawn position and the body sits on it.
      expect(Math.abs(m.posX - m.bodyX)).toBeLessThanOrEqual(1);
      expect(Math.abs(m.posY - m.bodyY)).toBeLessThanOrEqual(1);
    });
  }
});
