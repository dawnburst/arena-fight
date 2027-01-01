import { expect, test, waitForHook } from './fixtures.js';

// AF-0321: a failed enemy sprite-sheet download must leave the enemy alive with
// Phaser's missing-texture placeholder, not throw in createEnemySprite and freeze
// the wave on an untyped, unkillable sprite. Only `pageerror` is asserted: the
// aborted request itself also logs a console error, which is expected.
async function runWithBlockedSheet(page, game, folder, startWave, waitMs) {
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  await page.route(`**/assets/enemies/${folder}/**`, (r) => r.abort());
  await page.reload();
  await waitForHook(page);
  await game.startMenu();
  await page.evaluate((w) => window.__arena.control.startRun({ startWave: w }), startWave);
  await game.waitForScene('GameScene');
  await game.waitForState(() => window.__arena.state?.player);

  // Clear whatever is on the field until the next wave starts, noting every
  // enemy type seen with a finite hp (i.e. fully set up by its createX).
  const seen = new Set();
  const end = Date.now() + waitMs;
  let wave = startWave;
  while (Date.now() < end && wave === startWave) {
    const s = await page.evaluate(() => {
      const st = window.__arena.state;
      const out = {
        wave: st.wave,
        enemies: (st.enemies ?? []).map((e) => ({ type: e.type, hp: e.hp })),
      };
      window.__arena.control.refillPlayerHp();
      window.__arena.control.clearEnemies();
      return out;
    });
    for (const e of s.enemies) if (e.type && Number.isFinite(e.hp)) seen.add(e.type);
    wave = s.wave;
    await page.waitForTimeout(100);
  }
  return { pageErrors, seen, wave };
}

test.describe('missing enemy sprite sheet', () => {
  test('blocked monster sheet: wave 1 clears and wave 2 starts', async ({ page, game }) => {
    test.setTimeout(60_000);
    const r = await runWithBlockedSheet(page, game, 'monster', 1, 30_000);
    expect(r.pageErrors).toEqual([]);
    expect(r.wave).toBe(2);
  });

  test('blocked tank sheet: wave 17 spawns typed tanks and clears', async ({ page, game }) => {
    test.setTimeout(120_000);
    const r = await runWithBlockedSheet(page, game, 'tank', 17, 90_000);
    expect(r.pageErrors).toEqual([]);
    expect(r.wave).toBe(18);
    expect([...r.seen].some((t) => /tank/i.test(t))).toBe(true);
  });
});
