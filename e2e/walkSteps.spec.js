import { expect, test } from './fixtures.js';

// AF-0352: walking shows steps (walk1, idle, walk2, idle), the body bobs, and none of it
// moves the Arcade body.
test.describe('walk steps', () => {
  test('cycles through the poses, bobs, leaves the body alone and idles when stopped', async ({
    game,
  }) => {
    const { page } = game;
    await page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
    await game.waitForScene('GameScene');
    await game.waitForState(() => window.__arena.state?.player);
    await page.evaluate(() => window.__arena.control.placePlayer(150, 300));
    await page.waitForTimeout(200);
    const still = await page.evaluate(() => window.__arena.playerWalkProbe());
    expect(still.bobPx).toBe(0);

    await page.evaluate(() =>
      window.__arena.control.input({ moveX: 1, moveY: 0, aim: 0, fire: false }),
    );
    // Sample every animation frame for ~1 s of walking east.
    const all = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const out = [];
          const t0 = performance.now();
          const tick = () => {
            out.push(window.__arena.playerWalkProbe());
            if (performance.now() - t0 < 1000) requestAnimationFrame(tick);
            else resolve(out);
          };
          tick();
        }),
    );
    const samples = all.filter((s) => s.frame.includes('-east-')); // skip the turn-to-east frame
    const poseOf = (s) => s.frame.replace(/^.*-east-/, '');
    expect([...new Set(samples.map(poseOf))].sort()).toEqual(['idle', 'walk1', 'walk2']);
    // Order: walk1 and walk2 never follow each other directly.
    const seq = samples.map(poseOf).filter((f, i, a) => f !== a[i - 1]);
    for (let i = 1; i < seq.length; i++) {
      expect(seq[i - 1] === 'idle' || seq[i] === 'idle').toBe(true);
    }
    // The bob is 0 or 1 px, and the body never moves relative to the sprite position.
    const bobs = new Set(samples.map((s) => s.bobPx));
    expect([...bobs].every((b) => b === 0 || b === 1)).toBe(true);
    for (const s of samples) {
      expect(s.y).toBeCloseTo(still.y, 3);
      expect(s.bodyY - s.y).toBeCloseTo(still.bodyY - still.y, 3);
      expect(s.bodyX - s.x).toBeCloseTo(still.bodyX - still.x, 3);
      expect(s.bodyW).toBe(still.bodyW);
      expect(s.bodyH).toBe(still.bodyH);
      // The drawn lift equals the bob.
      expect(s.drawnTop).toBeCloseTo(still.drawnTop - s.bobPx, 3);
    }

    await page.evaluate(() =>
      window.__arena.control.input({ moveX: 0, moveY: 0, aim: 0, fire: false }),
    );
    await page.waitForTimeout(300);
    const stopped = await page.evaluate(() => window.__arena.playerWalkProbe());
    expect(stopped.frame).toMatch(/-east-idle$/);
    expect(stopped.bobPx).toBe(0);
    expect(stopped.drawnTop).toBeCloseTo(still.drawnTop, 3);
    expect(stopped.flipX).toBe(false);
  });
});
