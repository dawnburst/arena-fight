import { expect, test } from './fixtures.js';

// AF-0097: Phaser looks keys up by keyCode, which for letters follows the
// character the layout produces. On AZERTY the physical W/A positions send
// keyCode 90 (Z) and 81 (Q), so those must move the player up and left too.
const KEY = { W: 87, A: 65, S: 83, D: 68, Z: 90, Q: 81, UP: 38, LEFT: 37 };

async function startRun(game) {
  await game.page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
  await game.waitForScene('GameScene');
  await game.waitForState(() => window.__arena.state?.player);
}

// Re-centres the player, holds a key (synthetic keyCode event, as a layout
// would produce) for 600 ms and returns the displacement.
async function hold(game, keyCode) {
  return game.page.evaluate(async (kc) => {
    window.__arena.control.placePlayer(400, 300);
    await new Promise((r) => setTimeout(r, 100));
    const a = window.__arena.state.player;
    const fire = (type) =>
      window.dispatchEvent(new KeyboardEvent(type, { keyCode: kc, which: kc, bubbles: true }));
    fire('keydown');
    await new Promise((r) => setTimeout(r, 600));
    fire('keyup');
    const s = window.__arena.state;
    return { dx: s.player.x - a.x, dy: s.player.y - a.y, paused: s.paused };
  }, keyCode);
}

test.describe('AZERTY / QWERTY movement keys', () => {
  test('Z and Q move up and left; WASD and arrows unchanged', async ({ game }) => {
    test.setTimeout(60_000);
    await startRun(game);
    const T = 20;
    const cases = [
      ['W', 0, -1],
      ['A', -1, 0],
      ['S', 0, 1],
      ['D', 1, 0],
      ['Z', 0, -1],
      ['Q', -1, 0],
      ['UP', 0, -1],
      ['LEFT', -1, 0],
    ];
    for (const [name, sx, sy] of cases) {
      const r = await hold(game, KEY[name]);
      if (sx) expect(r.dx * sx, `${name} dx`).toBeGreaterThan(T);
      else expect(Math.abs(r.dx), `${name} dx`).toBeLessThan(8);
      if (sy) expect(r.dy * sy, `${name} dy`).toBeGreaterThan(T);
      else expect(Math.abs(r.dy), `${name} dy`).toBeLessThan(8);
      expect(r.paused, `${name} paused`).toBe(false);
    }
  });
});
