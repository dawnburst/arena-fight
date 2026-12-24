import { expect, test } from './fixtures.js';

// AF-0156: kill-drop coin lifetime counts live frames only, so a pause does not
// delete the coins on the floor.
// AF-0206: everything is judged by the coin's own game-time `lifeMs`. Wall time
// per frame depends on host load (frames over 100 ms are clamped), so it never
// decides a result.

const PAUSE = { holdMs: 6000, holdFrames: 30 };

// Watches the coins in the page, one sample per animation frame, until `until`
// holds: `lifeAtMost` (some coin's lifeMs got that low), `coins` (that few are
// left) or `holdMs` + `holdFrames` (that much time and that many frames passed).
// Enemies are cleared and HP refilled every frame so the run cannot end.
// `toggleFirst` flips pause before the first sample, `toggleLast` after the final
// one, each in the same tick so no frame slips between the flip and the reading.
// Each sample is the list of lifeMs values, one per coin.
const watch = (game, until, { toggleFirst = false, toggleLast = false } = {}) =>
  game.page.evaluate(
    ({ until, toggleFirst, toggleLast }) =>
      new Promise((resolve, reject) => {
        const arena = window.__arena;
        const samples = [];
        const t0 = performance.now();
        const step = () => {
          if (!arena.state) {
            reject(new Error('window.__arena.state is null: the run ended during the wait'));
            return;
          }
          arena.control.clearEnemies();
          arena.control.refillPlayerHp();
          const lives = arena.control
            .probeBodies()
            .filter((b) => b.kind === 'coin')
            .map((b) => b.lifeMs);
          samples.push(lives);
          const done =
            // No coin left: nothing more to wait for, the caller's assert reports it.
            lives.length === 0 ||
            (until.lifeAtMost != null && lives.some((l) => l != null && l <= until.lifeAtMost)) ||
            (until.coins != null && lives.length <= until.coins) ||
            (until.holdMs != null &&
              performance.now() - t0 >= until.holdMs &&
              samples.length >= until.holdFrames);
          if (!done) {
            requestAnimationFrame(step);
            return;
          }
          if (toggleLast) arena.control.togglePause();
          resolve({ samples, lives, paused: arena.control.probePause().paused });
        };
        if (toggleFirst) arena.control.togglePause();
        step();
      }),
    { until, toggleFirst, toggleLast },
  );

// One-off read of the coins.
const read = (game, options) => watch(game, { coins: Infinity }, options);

function expectNeverRises(samples, from) {
  samples.flat().reduce((prev, life) => {
    expect(life, 'lifeMs rose').toBeLessThanOrEqual(prev);
    return life;
  }, from);
}

async function setup(game, kinds) {
  await game.page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
  await game.waitForScene('GameScene');
  await game.waitForState(() => window.__arena.state != null);
  await game.page.evaluate((kinds) => {
    const c = window.__arena.control;
    c.clearEnemies();
    c.placePlayer(100, 100);
    kinds.forEach((kind, i) => {
      c.spawnProbeCoin(kind, 650 - i * 100, 480);
    });
  }, kinds);
}

// Pauses once a coin's lifeMs is down to `lifeAtMost` and holds for several
// seconds, checking the pause consumed none of the coin's life. Leaves the game
// paused and returns the coin's lifeMs at the pause.
async function pauseAndHold(game, lifeAtMost) {
  const before = await watch(game, { lifeAtMost }, { toggleLast: true });
  expect(before.paused, 'game did not pause').toBe(true);
  expect(before.lives, 'coin missing at pause').toHaveLength(1);

  const held = await watch(game, PAUSE);
  expect(held.lives, 'coin despawned during the pause').toHaveLength(1);
  expect(Math.abs(held.lives[0] - before.lives[0])).toBeLessThanOrEqual(100);
  return before.lives[0];
}

// Checks the first sample taken right after resuming still holds `paused`'s life.
function expectResumedWith(result, paused) {
  expect(result.paused, 'game did not resume').toBe(false);
  expect(result.samples[0], 'coin missing after resume').toHaveLength(1);
  expect(Math.abs(result.samples[0][0] - paused)).toBeLessThanOrEqual(100);
}

// Waits for the single coin to despawn, checking its life only ever falls from
// `from` and reaches about zero (it is not removed early). With `resume`, the
// game is resumed in the same tick as the first sample.
async function expectDespawn(game, from, { resume = false } = {}) {
  const result = await watch(game, { coins: 0 }, { toggleFirst: resume });
  if (resume) expectResumedWith(result, from);
  expect(result.lives).toHaveLength(0);
  expectNeverRises(result.samples, from);
  expect(result.samples.flat().at(-1), 'coin removed with life left').toBeLessThanOrEqual(200);
}

test.describe('coin lifetime vs pause', () => {
  test.beforeEach(() => {
    test.setTimeout(120_000);
  });

  test('a small coin survives a 6 s pause', async ({ game }) => {
    await setup(game, ['small']);
    const left = await pauseAndHold(game, 4000);
    const later = await watch(game, { lifeAtMost: left - 300 }, { toggleFirst: true });
    expectResumedWith(later, left);
    expect(later.lives, 'coin missing after resume').toHaveLength(1);
    expectNeverRises(later.samples, left);
  });

  test('unpaused, the coin still despawns at its lifetime', async ({ game }) => {
    await setup(game, ['small']);
    const { lives } = await read(game);
    expect(lives).toHaveLength(1);
    expect(lives[0]).toBeGreaterThan(4500);
    await expectDespawn(game, lives[0]);
  });

  test('after a pause the coin despawns about its remaining life after resume', async ({
    game,
  }) => {
    await setup(game, ['small']);
    const left = await pauseAndHold(game, 1000);
    expect(left).toBeLessThanOrEqual(1000); // the remainder, not a fresh life
    await expectDespawn(game, left, { resume: true });
  });

  test('a big boss coin never expires, with or without a pause', async ({ game }) => {
    // The small coin is the game-time clock: once it is gone, a full small-coin
    // lifetime has passed.
    await setup(game, ['big', 'small']);
    const start = await read(game);
    expect(start.lives, 'big and small coin not both spawned').toHaveLength(2);
    expect(
      start.lives.filter((l) => l === null),
      'big coin missing',
    ).toHaveLength(1);
    expect(
      start.lives.filter((l) => typeof l === 'number'),
      'small coin clock missing',
    ).toHaveLength(1);
    const { lives } = await watch(game, { coins: 1 }, { toggleLast: true });
    expect(lives).toEqual([null]);
    expect((await watch(game, PAUSE)).lives).toEqual([null]);
    await read(game, { toggleFirst: true });
    const resumed = await watch(game, { holdMs: 0, holdFrames: 10 });
    expect(resumed.paused).toBe(false);
    expect(resumed.lives).toEqual([null]);
  });
});
