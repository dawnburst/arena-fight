import { BASE_QUERY, expect, test, waitForHook, waitSteps } from './fixtures.js';

// AF-0236: player-hit edge tick and the fatal-hit beat. Non-fatal damage shows four
// thin edge strips, a shield-absorbed hit and a Phoenix revive show none, a fatal
// hit shows the white-to-red beat and still reaches the menu after the same 400 ms.
// Low quality draws neither. `quality=high` is forced: Canvas is Low under Auto.

const control = (page, name, ...args) =>
  page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);
const fx = (page) => page.evaluate(() => window.__arena.state.playerHitFx);

async function start(page, renderer, quality) {
  await page.goto(`${BASE_QUERY}&renderer=${renderer}&quality=${quality}&seed=7`);
  await waitForHook(page);
  await control(page, 'startRun', { startWave: 1 });
  await page.waitForFunction(() => window.__arena.state?.player);
  await control(page, 'holdSpawns');
  await control(page, 'clearEnemies');
  await waitSteps(page, 3);
}

// Kills the player and reports: how long until MainMenuScene is active in wall
// time (`ms`, never shorter than the game wait) and in game time (`gameMs`, the
// scene clock at the last frame seen before the menu, so it does not stretch on a
// slow software renderer), the longest single game-clock step seen (`maxStep`; on
// slow software WebGL one frame can advance the clock by 100 ms or more), whether
// the beat was seen, and whether it had finished before the menu.
function fatalRun(page) {
  return page.evaluate(async () => {
    const a = window.__arena;
    const t0 = performance.now();
    const g0 = a.state.t;
    let gLast = g0;
    let maxStep = 0;
    a.control.hurtPlayer(99);
    const first = a.state.playerHitFx;
    let seen = first.fatal === 1;
    let last = first.fatal;
    let midShot = null;
    while (!a.activeSceneKeys.includes('MainMenuScene')) {
      await new Promise((r) => requestAnimationFrame(r));
      const s = a.state?.playerHitFx;
      if (s) {
        last = s.fatal;
        const g = a.state?.t ?? gLast;
        maxStep = Math.max(maxStep, g - gLast);
        gLast = g;
        seen = seen || s.fatal === 1;
        if (performance.now() - t0 > 150 && !midShot) midShot = s.fatal;
      }
      if (performance.now() - t0 > 5000) break;
    }
    return {
      ms: performance.now() - t0,
      gameMs: gLast - g0,
      maxStep,
      seen,
      lastBeforeMenu: last,
      mid: midShot,
      first,
    };
  });
}

for (const renderer of ['canvas', 'webgl']) {
  test(`non-fatal damage shows a thin short edge tick on ${renderer}`, async ({ page }) => {
    await start(page, renderer, 'high');
    await control(page, 'setPlayerHp', 5);
    await control(page, 'hurtPlayer', 1);
    const s = await fx(page);
    expect(s.tick).toBe(1);
    expect(s.tickAlpha).toBeGreaterThan(0);
    expect(s.tickAlpha).toBeLessThanOrEqual(0.35);
    expect(s.tickRects).toHaveLength(4);
    for (const r of s.tickRects) {
      expect(Math.min(r.w, r.h)).toBeLessThanOrEqual(12);
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(800);
      expect(r.y + r.h).toBeLessThanOrEqual(600);
    }
    expect(s.fatal).toBe(0);
    // It ends on its own (game time), and was never alive for more than its life.
    await page.waitForFunction(() => window.__arena.state.playerHitFx.tick === 0);
    expect((await fx(page)).started.ticks).toBe(1);
  });

  test(`a shield-absorbed hit and a Phoenix revive show no cue on ${renderer}`, async ({
    page,
  }) => {
    await start(page, renderer, 'high');
    await control(page, 'setPlayerHp', 5);
    await control(page, 'grantShield');
    await control(page, 'hurtPlayer', 1);
    expect(await fx(page)).toMatchObject({ tick: 0, fatal: 0, started: { ticks: 0, fatals: 0 } });
    // Phoenix: the lethal hit is revived, no fatal beat and no menu.
    await control(page, 'setPhoenixCharges', 1);
    await control(page, 'setPlayerHp', 1);
    // hurtPlayer clears the hit immunity itself.
    const result = await page.evaluate(() => {
      window.__arena.control.hurtPlayer(5);
      return window.__arena.state.playerHitFx;
    });
    expect(result.fatal).toBe(0);
    expect(result.started.fatals).toBe(0);
    expect(await page.evaluate(() => window.__arena.activeSceneKeys)).toContain('GameScene');
  });

  test(`a fatal hit plays the beat inside the 400 ms window on ${renderer}`, async ({ page }) => {
    await start(page, renderer, 'high');
    const run = await fatalRun(page);
    expect(run.first.fatal).toBe(1);
    expect(run.first.tick).toBe(0);
    expect(run.mid).toBe(1); // still drawing 150 ms in, while physics is paused
    expect(run.seen).toBe(true);
    expect(run.lastBeforeMenu).toBe(0); // finished (320 ms) before the menu at 400 ms
    // Same wait as before the change: 400 ms plus at most a few frames of slack.
    expect(run.ms).toBeGreaterThanOrEqual(395);
    // Game time, not wall time: software WebGL runs slower than real time. The
    // scene switch can show one more (possibly long) frame, so allow one step.
    expect(run.gameMs).toBeLessThan(700 + run.maxStep);
  });

  test(`low quality draws neither effect and waits the same on ${renderer}`, async ({ page }) => {
    await start(page, renderer, 'low');
    await control(page, 'setPlayerHp', 5);
    await control(page, 'hurtPlayer', 1);
    expect(await fx(page)).toMatchObject({ tick: 0, fatal: 0, started: { ticks: 0, fatals: 0 } });
    const run = await fatalRun(page);
    expect(run.first.fatal).toBe(0);
    expect(run.seen).toBe(false);
    expect(run.ms).toBeGreaterThanOrEqual(395);
    // Game time, not wall time: software WebGL runs slower than real time. The
    // scene switch can show one more (possibly long) frame, so allow one step.
    expect(run.gameMs).toBeLessThan(700 + run.maxStep);
  });
}

test('the tick freezes while paused', async ({ page }) => {
  await start(page, 'canvas', 'high');
  await control(page, 'setPlayerHp', 5);
  await control(page, 'hurtPlayer', 1);
  await control(page, 'togglePause');
  const a = await fx(page);
  await page.waitForTimeout(600); // longer than its 140 ms life
  const b = await fx(page);
  expect(a.tick).toBe(1);
  expect(b.tick).toBe(1);
  expect(b.tickAlpha).toBe(a.tickAlpha);
  await control(page, 'togglePause');
  await page.waitForFunction(() => window.__arena.state.playerHitFx.tick === 0);
});

test('the tick strips stay thin on a phone canvas', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto(`${baseURL}${BASE_QUERY}&renderer=canvas&quality=high&seed=7`);
  await waitForHook(page);
  await control(page, 'startRun', { startWave: 1 });
  await page.waitForFunction(() => window.__arena.state?.player);
  await control(page, 'setPlayerHp', 5);
  await control(page, 'hurtPlayer', 1);
  const s = await fx(page);
  expect(s.tick).toBe(1);
  for (const r of s.tickRects) expect(Math.min(r.w, r.h)).toBeLessThanOrEqual(12);
  await context.close();
});
