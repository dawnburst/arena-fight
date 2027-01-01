import { BASE_QUERY, expect, test, waitForHook } from './fixtures.js';

// AF-0234: a combo milestone pops the HUD combo text and a break turns it red
// (Text colour, so Canvas shows it too); Low quality skips the pop but keeps the
// sound. The kill and the read happen in one page call, so no timing is involved.
// `quality=high` is forced: Canvas is Low under Auto.

const control = (page, name, ...args) =>
  page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);

async function start(page, renderer, quality) {
  await page.goto(`${BASE_QUERY}&renderer=${renderer}&quality=${quality}`);
  await waitForHook(page);
  await control(page, 'startRun', { startWave: 1 });
  await page.waitForFunction(() => window.__arena.state?.player);
  await control(page, 'holdSpawns');
  await control(page, 'clearEnemies');
}

// Kills `n` swarmers at once and reads the combo text in the same call.
const killSwarmers = (page, n) =>
  page.evaluate(async (count) => {
    const c = window.__arena.control;
    for (let i = 0; i < count; i++) c.spawnFoe('Swarmer', 300 + i * 20, 150);
    c.hitFoes(999);
    return window.__arena.state.comboFx;
  }, n);

for (const renderer of ['canvas', 'webgl']) {
  test(`a milestone pops the combo text and a break turns it red on ${renderer}`, async ({
    page,
  }) => {
    await start(page, renderer, 'high');
    const idle = await page.evaluate(() => window.__arena.state.comboFx);
    expect(idle).toMatchObject({ scale: 1, pops: 0 });

    // Combo 1 -> 4: no milestone yet.
    expect(await killSwarmers(page, 3)).toMatchObject({ pops: 0, scale: 1 });
    // Combo 4 -> 5 is the first milestone: the text is scaled up right away.
    const popped = await killSwarmers(page, 1);
    expect(popped.pops).toBe(1);
    expect(popped.scale).toBeGreaterThan(1);
    expect(popped.color).toBe(idle.color);
    // It eases back to 1 on game steps.
    await page.waitForFunction(() => window.__arena.state.comboFx.scale === 1);

    // The combo times out: the text turns red, then white again.
    await page.waitForFunction(() => window.__arena.state.comboFx.breaks === 1);
    expect(await page.evaluate(() => window.__arena.state.comboFx.color)).toBe('#ff5252');
    await page.waitForFunction(() => window.__arena.state.comboFx.color !== '#ff5252');
    expect(await page.evaluate(() => window.__arena.state.comboFx.color)).toBe(idle.color);
  });
}

test('low quality skips the pop but keeps the sound and the red break', async ({ page }) => {
  await start(page, 'canvas', 'low');
  const fx = await killSwarmers(page, 5);
  expect(fx).toMatchObject({ pops: 0, scale: 1 });
  expect(fx.sfx.played).toBeGreaterThan(0);
  // The combo times out and the text still turns red, then white again.
  await page.waitForFunction(() => window.__arena.state.comboFx.breaks === 1);
  expect(await page.evaluate(() => window.__arena.state.comboFx.color)).toBe('#ff5252');
  await page.waitForFunction(() => window.__arena.state.comboFx.color === '#ffffff');
  expect(await page.evaluate(() => window.__arena.state.comboFx.pops)).toBe(0);
});

// AF-0271: the combo text fades over the last fadeMs before the reset.
for (const renderer of ['canvas', 'webgl']) {
  test(`the combo text fades before the combo resets on ${renderer}`, async ({ page }) => {
    await start(page, renderer, 'high');
    const fresh = await killSwarmers(page, 2);
    expect(fresh.alpha).toBe(1);
    // Past resetMs - fadeMs without a kill, still before the reset.
    await page.waitForFunction(() => {
      const s = window.__arena.state;
      return s.combo >= 2 && s.comboMsLeft < 600 && s.comboMsLeft > 0;
    });
    const fading = await page.evaluate(() => window.__arena.state.comboFx.alpha);
    expect(fading).toBeLessThan(1);
    expect(fading).toBeGreaterThanOrEqual(0.35);
    // A new kill restores it on the same frame.
    expect((await killSwarmers(page, 1)).alpha).toBe(1);
  });
}
