import { expect, pressKey, test } from './fixtures.js';

test.describe('gameplay flow', () => {
  test('starts a run, spawns enemies, and scores', async ({ game, errors }) => {
    // Gameplay is driven in real time (fire on the update tick), so allow more
    // than the default per-test budget.
    test.setTimeout(90_000);

    await game.startMenu();

    // START is the default-selected action and starts a non-tutorial run.
    await pressKey(game.page, 'Enter');
    await game.waitForScene('GameScene');

    const state = await game.state();
    expect(state).not.toBeNull();
    expect(state.wave).toBeGreaterThanOrEqual(1);
    expect(state.gameOver).toBe(false);

    // Enemies spawn shortly after the run begins.
    await game.waitForState(() => window.__arena.state?.enemyCount > 0);

    // Hold fire (mouse down) and keep the aim on the nearest enemy. Enemy and
    // player positions in __arena.state are world coordinates (arena.w x
    // arena.h); the canvas may be scaled, so map them onto its bounding box.
    const box = await game.page.locator('#game canvas').boundingBox();
    const toScreen = (s, wx, wy) => ({
      x: box.x + (wx / s.arena.w) * box.width,
      y: box.y + (wy / s.arena.h) * box.height,
    });

    await game.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await game.page.mouse.down();

    let scored = false;
    let last = null;
    const deadline = Date.now() + 60_000;
    while (!scored && Date.now() < deadline) {
      const s = await game.state();
      if (!s) break;
      last = s;
      if (s.score > 0 || s.gameOver) {
        scored = s.score > 0;
        break;
      }
      const target = s.enemies?.[0]; // nearest first
      if (target) {
        const p = toScreen(s, target.x, target.y);
        await game.page.mouse.move(p.x, p.y);
      }
      await game.page.waitForTimeout(100);
    }

    await game.page.mouse.up();

    const summary = last
      ? `wave=${last.wave} score=${last.score} enemyCount=${last.enemyCount} hp=${last.player?.hp} gameOver=${last.gameOver}`
      : 'no state';
    expect(
      scored,
      `${last?.gameOver ? 'run ended before any score' : 'no score before deadline'}; last state: ${summary}`,
    ).toBe(true);
    expect(errors.messages).toEqual([]);
  });
});
