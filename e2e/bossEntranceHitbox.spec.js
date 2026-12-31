import { expect, test } from './fixtures.js';

// AF-0267: the boss is drawn 1.5x and fades in over CFG.boss.introMs, but its
// contact circle must stay at the rest radius (hitRadius, 66 px in world space)
// and centred on the boss for the whole entrance. Phaser multiplies an Arcade
// body by the sprite scale, so the tween must not grow the body.
const REST_RADIUS = 66;
const WINDOW_MS = 1200;

// One sample per game step for `ms`, read inside the page.
function sampleEntrance(page, ms) {
  return page.evaluate(
    (duration) =>
      new Promise((resolve) => {
        const samples = [];
        const end = performance.now() + duration;
        let last = -1;
        const tick = () => {
          const info = window.__arena.bossBodyInfo();
          if (info && info.step !== last) {
            last = info.step;
            samples.push(info);
          }
          if (performance.now() < end) requestAnimationFrame(tick);
          else resolve(samples);
        };
        tick();
      }),
    ms,
  );
}

function expectRestBody(samples, hasArt) {
  expect(samples.length, 'sampled several steps').toBeGreaterThan(5);
  expect(samples[0].hasSpriteArt).toBe(hasArt);
  // The visual entrance really ran (the scale changes a lot while sampling).
  const scales = samples.map((s) => s.scale);
  expect(Math.max(...scales) / Math.min(...scales)).toBeGreaterThan(1.2);
  for (const s of samples) {
    expect(Math.abs(s.radius - REST_RADIUS), `radius ${s.radius} at scale ${s.scale}`).toBeLessThan(
      1,
    );
    expect(Math.abs(s.cx - s.x)).toBeLessThan(1);
    expect(Math.abs(s.cy - s.y)).toBeLessThan(1);
  }
}

test.describe('boss entrance hitbox (AF-0267)', () => {
  test('art-backed boss keeps the rest radius while it scales in', async ({ game }) => {
    await game.page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
    await game.waitForScene('GameScene');
    await game.page.waitForFunction(() => window.__arena.textureLoaded('boss-warden-idle-s'));
    await game.page.evaluate(() => window.__arena.control.startRun({ startWave: 10 }));
    await game.waitForState(() => window.__arena.state?.boss);
    expectRestBody(await sampleEntrance(game.page, WINDOW_MS), true);
  });

  test('drawn-circle fallback boss keeps the rest radius while it scales in', async ({ game }) => {
    await game.page.evaluate(() => window.__arena.control.hideTexture('boss-warden-idle-s'));
    await game.page.evaluate(() => window.__arena.control.startRun({ startWave: 10 }));
    await game.waitForScene('GameScene');
    await game.waitForState(() => window.__arena.state?.boss);
    expectRestBody(await sampleEntrance(game.page, WINDOW_MS), false);
  });
});
