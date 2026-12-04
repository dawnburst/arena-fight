import { expect, test } from './fixtures.js';

// AF-0033: the poison puddle's Arcade body must sit on the drawn disc. A mocked
// body cannot show the offset bug, so this runs real physics in the browser.
const PUDDLE = { x: 400, y: 300 };

async function startRun(game) {
  await game.page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
  await game.waitForScene('GameScene');
  await game.waitForState(() => window.__arena.state?.player);
}

const sleep = (game, ms) => game.page.waitForTimeout(ms);

test.describe('poison puddle hitbox', () => {
  test('body is centred on the drawn puddle after physics steps', async ({ game }) => {
    await startRun(game);
    await game.page.evaluate(({ x, y }) => window.__arena.control.spawnPoisonPuddle(x, y), PUDDLE);
    await sleep(game, 300);
    const { bodies, radius } = await game.page.evaluate(() => ({
      bodies: window.__arena.control.hazardBodies(),
      radius: window.__arena.state.hazards[0]?.radius,
    }));
    expect(bodies).toHaveLength(1);
    expect(Math.abs(bodies[0].cx - PUDDLE.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(bodies[0].cy - PUDDLE.y)).toBeLessThanOrEqual(1);
    expect(bodies[0].halfWidth).toBe(radius);
  });

  test('hurts at the centre, not 1.5 radii up-left of it', async ({ game }) => {
    test.setTimeout(60_000);
    await startRun(game);
    const poisonHits = () =>
      game.page.evaluate(
        () =>
          window.__arena.control.drainEvents().filter((e) => e.source === 'hazard:poison').length,
      );
    await game.page.evaluate(({ x, y }) => window.__arena.control.spawnPoisonPuddle(x, y), PUDDLE);
    const r = await game.page.evaluate(() => window.__arena.state.hazards[0].radius);

    // Outside the drawn disc, inside the old (-r, -r) shifted circle.
    const off = (1.5 * r) / Math.SQRT2;
    await game.page.evaluate(({ x, y }) => window.__arena.control.placePlayer(x, y), {
      x: PUDDLE.x - off,
      y: PUDDLE.y - off,
    });
    await poisonHits();
    await sleep(game, 800);
    expect(await poisonHits()).toBe(0);

    await game.page.evaluate(({ x, y }) => window.__arena.control.placePlayer(x, y), PUDDLE);
    await sleep(game, 800);
    expect(await poisonHits()).toBeGreaterThan(0);
  });
});
