import { expect, test } from './fixtures.js';

// AF-0191: the player's drawn pixels must stay inside the canvas at every wall
// and corner (the 18x26 body alone was clamped, so the 64 px frame used to hang
// ~23 px off-canvas at the left/right walls).
const KEY = { W: 87, A: 65, S: 83, D: 68, SPACE: 32 };
const HOLDS = [
  ['right', ['D']],
  ['left', ['A']],
  ['up', ['W']],
  ['down', ['S']],
  ['up-right', ['W', 'D']],
  ['up-left', ['W', 'A']],
  ['down-right', ['S', 'D']],
  ['down-left', ['S', 'A']],
];

async function startRun(game) {
  await game.page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
  await game.waitForScene('GameScene');
  await game.waitForState(() => window.__arena.state?.player);
}

function hold(game, keys, ms = 3000) {
  return game.page.evaluate(
    async ([codes, wait]) => {
      window.__arena.control.placePlayer(400, 300);
      const fire = (type) => {
        for (const kc of codes)
          window.dispatchEvent(new KeyboardEvent(type, { keyCode: kc, which: kc, bubbles: true }));
      };
      fire('keydown');
      // Sample the whole hold: the drawn frame changes with the walk cycle.
      let agg = null;
      for (let t = 0; t < wait; t += 50) {
        await new Promise((r) => setTimeout(r, 50));
        const b = window.__arena.playerVisibleBounds();
        if (!b) continue; // frame not readable this tick
        agg = agg
          ? {
              ...b,
              left: Math.min(agg.left, b.left),
              top: Math.min(agg.top, b.top),
              right: Math.max(agg.right, b.right),
              bottom: Math.max(agg.bottom, b.bottom),
            }
          : b;
      }
      fire('keyup');
      return agg;
    },
    [keys.map((k) => KEY[k]), ms],
  );
}

function expectInside(b) {
  expect(b.left).toBeGreaterThanOrEqual(-0.5);
  expect(b.top).toBeGreaterThanOrEqual(-0.5);
  expect(b.right).toBeLessThanOrEqual(b.width + 0.5);
  expect(b.bottom).toBeLessThanOrEqual(b.height + 0.5);
}

test.describe('player edge bounds', () => {
  for (const [name, keys] of HOLDS) {
    test(`holding ${name} keeps the drawn player inside the canvas`, async ({ game }) => {
      await startRun(game);
      const b = await hold(game, keys);
      expectInside(b);
      // The clamp was actually exercised: the art reached each held wall
      // (within the side margin of the narrowest facing frame, up to ~13 px).
      const reach = { W: b.top, A: b.left, S: b.height - b.bottom, D: b.width - b.right };
      for (const k of keys) expect(reach[k], `reached the ${k} wall`).toBeLessThanOrEqual(16);
    });
  }

  test('a dash into the wall cannot push the art past the edge', async ({ game }) => {
    await startRun(game);
    const b = await game.page.evaluate(async () => {
      window.__arena.control.placePlayer(770, 300);
      const fire = (type, kc) =>
        window.dispatchEvent(new KeyboardEvent(type, { keyCode: kc, which: kc, bubbles: true }));
      fire('keydown', 68);
      fire('keydown', 32);
      await new Promise((r) => setTimeout(r, 300));
      const out = window.__arena.playerVisibleBounds();
      fire('keyup', 32);
      fire('keyup', 68);
      return out;
    });
    expectInside(b);
  });

  test('a resize pulls a player left outside the new bounds back in', async ({ game }) => {
    await startRun(game);
    const b = await game.page.evaluate(async () => {
      window.__arena.control.placePlayer(780, 590);
      window.__arena.resizeGameTo(600, 450);
      await new Promise((r) => setTimeout(r, 200));
      return window.__arena.playerVisibleBounds();
    });
    expectInside(b);
  });
});
