import { BASE_QUERY, expect, test, waitForHook, waitSteps } from './fixtures.js';

// AF-0235: boss hit confirmation. Weak hits are near 0 % in normal play, so the
// `hitBoss` test hook forces one at a node. Each hit and its counts are read in the
// same page call, so no timing is involved. `quality=high` is forced: Canvas is
// Low under Auto.

const control = (page, name, ...args) =>
  page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);

async function start(page, renderer, quality) {
  await page.goto(`${BASE_QUERY}&renderer=${renderer}&quality=${quality}&seed=7`);
  await waitForHook(page);
  await control(page, 'startRun', { startWave: 10 });
  await page.waitForFunction(() => window.__arena.state?.boss, null, { timeout: 30_000 });
  await control(page, 'setPlayerHp', 99);
  await waitSteps(page, 3);
}

// Lets the marker rate limit (150 ms of game time) and the effects expire.
const settle = async (page) => {
  await page.waitForFunction(() => {
    const f = window.__arena.state?.bossFx;
    return f && f.pain + f.rings + f.markers === 0;
  });
};

for (const renderer of ['canvas', 'webgl']) {
  test(`boss hit cues by hit type on ${renderer}`, async ({ page }) => {
    await start(page, renderer, 'high');

    // Shielded non-weak hit: neither cue, shield numbers move by the amount.
    const shield = await control(page, 'hitBoss', 'shield', 1);
    expect(shield.bossFx).toMatchObject({ pain: 0, rings: 0, markers: 0 });
    expect(shield.after.hp).toBe(shield.before.hp);
    expect(shield.after.shield).toBe(shield.before.shield - 1);

    // Shield-down body hit: the pain ellipse only, HP down by exactly the amount.
    const body = await control(page, 'hitBoss', 'body', 1);
    expect(body.bossFx).toMatchObject({ pain: 1, rings: 0, markers: 0 });
    expect(body.after.hp).toBe(body.before.hp - 1);
    expect(body.after.shield).toBe(body.before.shield);
    // A second body hit restarts the same ellipse: still one live.
    expect((await control(page, 'hitBoss', 'body', 1)).bossFx.pain).toBe(1);
    await settle(page);

    // Weak hit: ring plus the x2.5 text, HP down by amount x damageMult.
    const weak = await control(page, 'hitBoss', 'weak', 2);
    expect(weak.bossFx).toMatchObject({ pain: 0, rings: 1, markers: 1, markerText: ['x2.5'] });
    expect(weak.after.hp).toBe(weak.before.hp - 2 * 2.5);
    // A second weak hit in the same instant is rate limited: still one marker.
    expect((await control(page, 'hitBoss', 'weak', 1)).bossFx.markers).toBe(1);

    // Caps hold over a burst of weak hits spread over game time.
    for (let i = 0; i < 12; i++) {
      await waitSteps(page, 6);
      await control(page, 'hitBoss', 'weak', 1);
    }
    const state = await page.evaluate(() => window.__arena.state.bossFx);
    expect(state.started.markerPeak).toBeLessThanOrEqual(4);
    expect(state.rings).toBeLessThanOrEqual(2);
  });

  test(`low quality keeps only the x2.5 text, capped at 2, on ${renderer}`, async ({ page }) => {
    await start(page, renderer, 'low');
    expect((await control(page, 'hitBoss', 'body', 1)).bossFx).toMatchObject({
      pain: 0,
      rings: 0,
      markers: 0,
    });
    const weak = await control(page, 'hitBoss', 'weak', 1);
    expect(weak.bossFx).toMatchObject({ pain: 0, rings: 0, markers: 1, markerText: ['x2.5'] });
    for (let i = 0; i < 12; i++) {
      await waitSteps(page, 6);
      await control(page, 'hitBoss', 'weak', 1);
    }
    const fx = await page.evaluate(() => window.__arena.state.bossFx);
    expect(fx.started.markerPeak).toBeLessThanOrEqual(2);
    expect(fx.started.pain).toBe(0);
    expect(fx.started.rings).toBe(0);
  });
}

test('the marker freezes while paused', async ({ page }) => {
  await start(page, 'canvas', 'high');
  await control(page, 'hitBoss', 'weak', 1);
  await control(page, 'togglePause');
  const a = await page.evaluate(() => window.__arena.state.bossFx.markerText);
  await page.waitForTimeout(1500);
  const b = await page.evaluate(() => window.__arena.state.bossFx);
  expect(a).toEqual(['x2.5']);
  expect(b.markerText).toEqual(['x2.5']); // longer than its 700 ms life, still shown
  await control(page, 'togglePause');
});

// The text, taken over its whole rise, must not touch the boss bar, the boss name
// and phase labels, the HUD texts or the touch buttons.
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const touch = (w, h) => ({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });

for (const [w, h] of [
  [800, 600],
  [844, 390],
  [600, 450],
]) {
  test(`the marker clears the boss bar and HUD at ${w}x${h}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext(touch(w, h));
    const page = await context.newPage();
    await page.goto(`${baseURL}${BASE_QUERY}&renderer=canvas&quality=high&seed=7`);
    await waitForHook(page);
    await control(page, 'startRun', { startWave: 10 });
    await page.waitForFunction(() => window.__arena.state?.boss, null, { timeout: 30_000 });
    await page.waitForFunction(() => window.__arena.bossBarInfo() !== null);
    await control(page, 'setPlayerHp', 99);
    await page.evaluate(() => {
      const gs = window.__arena.control;
      gs.hitBoss('weak', 1);
    });
    const layout = await page.evaluate(() => window.__arena.textLayout());
    const rise = 24;
    const marker = layout.texts.find((t) => t.text === 'x2.5');
    expect(marker, 'marker text is in the layout').toBeTruthy();
    const risen = { x: marker.x, w: marker.w, y: marker.y - rise, h: marker.h + rise };
    const bar = await page.evaluate(() => window.__arena.bossBarInfo());
    expect(overlap(risen, bar.bg)).toBe(false);
    for (const t of layout.texts) {
      if (t === marker) continue;
      expect(overlap(risen, t), `marker overlaps "${t.text}"`).toBe(false);
    }
    for (const b of layout.buttons)
      expect(overlap(risen, b), `marker overlaps ${b.id}`).toBe(false);
    await context.close();
  });
}
