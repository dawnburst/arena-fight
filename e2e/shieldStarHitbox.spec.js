import { expect, test, waitSteps } from './fixtures.js';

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
      // The rotate/scale pivot is the spawn position and the body sits on it.
      expect(Math.abs(m.posX - m.bodyX)).toBeLessThanOrEqual(1);
      expect(Math.abs(m.posY - m.bodyY)).toBeLessThanOrEqual(1);
    });
  }

  // Player body centre at distance d from the drawn star centre, in 4 directions:
  // inside the touch distance (player half-size + star radius) picks it up,
  // outside does not. The star is on a stationary pivot, so this is symmetric.
  const HALF = { x: 9, y: 13 };
  const R = 14;
  for (const [dir, ux, uy] of [
    ['east', 1, 0],
    ['west', -1, 0],
    ['south', 0, 1],
    ['north', 0, -1],
  ]) {
    for (const [label, gap, collected] of [
      ['inside', -3, true],
      ['outside', 3, false],
    ]) {
      test(`player ${label} the touch distance to the ${dir} ${collected ? 'collects' : 'misses'} it`, async ({
        game,
      }) => {
        await startRun(game);
        await game.page.evaluate(() => window.__arena.control.holdSpawns());
        // AF-0362: the run starts with the player at the arena centre, which is
        // where the star is parked. If a game step ran between the probe and the
        // move away (any slow runner), the player collected the star there, the
        // drain below threw the event away and the real check saw no star. So the
        // player goes first, and the star is only parked once it is clear of it.
        await game.page.evaluate(() => window.__arena.control.placePlayer(100, 500));
        await waitSteps(game.page, 3);
        const m = await probe(game, 400, 300, 0, 1);
        const d = R + (ux ? HALF.x : HALF.y) + gap;
        const tx = m.drawnX + ux * d;
        const ty = m.drawnY + uy * d;
        await waitSteps(game.page, 3);
        const c = await game.page.evaluate(() => window.__arena.control.playerBodyCenter());
        const starLive = await game.page.evaluate(() => window.__arena.control.drainEvents());
        expect(
          starLive.some((e) => e.type === 'pickup'),
          'the star was collected before the check began',
        ).toBe(false);
        await game.page.evaluate(
          ([x, y]) => window.__arena.control.placePlayer(x, y),
          [tx - (c.x - 100), ty - (c.y - 500)],
        );
        // Steps, not milliseconds: the overlap is read once per physics step.
        await waitSteps(game.page, 5);
        const after = await game.page.evaluate(() => window.__arena.control.playerBodyCenter());
        expect(Math.abs(after.x - tx)).toBeLessThanOrEqual(1);
        expect(Math.abs(after.y - ty)).toBeLessThanOrEqual(1);
        const events = await game.page.evaluate(() => window.__arena.control.drainEvents());
        const got = events.some((e) => e.type === 'pickup' && e.kind === 'shield');
        expect(got).toBe(collected);
      });
    }
  }
});
