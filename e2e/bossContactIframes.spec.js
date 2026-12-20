import { expect, test } from './fixtures.js';

// AF-0190: holding the player inside the boss overlap must not let a second
// boss contact land sooner than CFG.boss.contactInvulnMs after the first.
const WINDOW_MS = 700;
const HOLD_MS = 4500;

async function startBossRun(game) {
  await game.page.evaluate(() => window.__arena.control.startRun({ startWave: 10 }));
  await game.waitForScene('GameScene');
  await game.waitForState(() => window.__arena.state?.boss);
  await game.page.evaluate(() => window.__arena.control.setPlayerHp(50));
}

// Re-parks the player on the boss every ~25 ms for `ms`, then returns the
// test events (stamped in game time, so load cannot skew the gaps).
function holdOnBoss(page, ms, withShield) {
  return page.evaluate(
    ([duration, shield]) =>
      new Promise((resolve) => {
        const end = performance.now() + duration;
        if (shield) window.__arena.control.grantShield();
        const timer = setInterval(() => {
          const s = window.__arena.state;
          if (s?.boss) window.__arena.control.holdPlayerAt(s.boss.x, s.boss.y);
          if (performance.now() >= end) {
            clearInterval(timer);
            resolve({ events: window.__arena.control.drainEvents() });
          }
        }, 25);
      }),
    [ms, withShield],
  );
}

const gaps = (times) => times.slice(1).map((t, i) => t - times[i]);

test.describe('boss contact i-frames (AF-0190)', () => {
  test('held in the overlap, contact:boss hits are >= contactInvulnMs apart', async ({ game }) => {
    await startBossRun(game);
    const { events } = await holdOnBoss(game.page, HOLD_MS, false);
    const hits = events
      .filter((e) => e.type === 'damage' && e.source === 'contact:boss')
      .map((e) => e.t);
    expect(hits.length, 'boss contact landed at least twice').toBeGreaterThanOrEqual(2);
    for (const gap of gaps(hits)) expect(gap).toBeGreaterThanOrEqual(WINDOW_MS);
  });

  test('with the shield, boss blocks drain no faster than one per contactInvulnMs', async ({
    game,
  }) => {
    await startBossRun(game);
    const { events } = await holdOnBoss(game.page, HOLD_MS, true);
    const blocks = events
      .filter((e) => e.type === 'shieldBlock' && e.source === 'contact:boss')
      .map((e) => e.t);
    expect(blocks.length, 'shield blocked at least twice').toBeGreaterThanOrEqual(2);
    for (const gap of gaps(blocks)) expect(gap).toBeGreaterThanOrEqual(WINDOW_MS);
  });
});
