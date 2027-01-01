import { BASE_QUERY, expect, test, waitForHook, waitSteps } from './fixtures.js';

// AF-0239: the rare healing heart restores 1 HP, never above max HP (including a
// gift's temporary max-HP change), blinks and vanishes after 6 s, and is only
// forced onto the field here. The owner's wave rules (OD-033: one taken per wave,
// 20-25 s, not every wave, none at 3 or fewer enemies left) run on the real wave
// plan; the long timings are covered by unit tests, so most specs stage the delay.

const control = (page, name, ...args) =>
  page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);
const state = (page) => page.evaluate(() => window.__arena.state);

async function start(page, renderer) {
  await page.goto(`${BASE_QUERY}&renderer=${renderer}&quality=high&seed=7`);
  await waitForHook(page);
  await control(page, 'startRun', { startWave: 1 });
  await page.waitForFunction(() => window.__arena.state?.player);
  await control(page, 'holdSpawns');
  await control(page, 'clearEnemies');
  await waitSteps(page, 3);
}

async function heartOnPlayer(page) {
  expect(await control(page, 'spawnHeal')).toBe(true);
  const heart = (await state(page)).pickups.find((p) => p.kind === 'heal');
  expect(heart).toBeTruthy();
  await control(page, 'placePlayer', heart.x, heart.y);
}

for (const renderer of ['canvas', 'webgl']) {
  test(`a heart heals 1 HP and never above max on ${renderer}`, async ({ page }) => {
    await start(page, renderer);
    await control(page, 'setPlayerHp', 1);
    await heartOnPlayer(page);
    await page.waitForFunction(() => window.__arena.state.player.hp === 2);
    let s = await state(page);
    expect(s.player.maxHp).toBe(3);
    expect(s.pickups.some((p) => p.kind === 'heal')).toBe(false);
    expect(s.heal).toMatchObject({ spawned: 1, picked: 1, out: false });

    // At full HP the heart is not taken (nothing to heal) and HP stays at max.
    await control(page, 'setPlayerHp', 3);
    await heartOnPlayer(page);
    await waitSteps(page, 6);
    s = await state(page);
    expect(s.player.hp).toBe(3);
    expect(s.heal.picked).toBe(1);
    expect(s.pickups.some((p) => p.kind === 'heal')).toBe(true);
  });

  test(`temp gift max HP: Steel Plate 3 of 4 heals to 4, Glass Cannon caps at 2 on ${renderer}`, async ({
    page,
  }) => {
    await start(page, renderer);
    await control(page, 'grantGiftMod', 'steel-plate');
    await waitSteps(page, 2);
    expect((await state(page)).player.maxHp).toBe(4);
    // The gift itself adds the extra HP; hurt the player so the heart has room.
    await control(page, 'setPlayerHp', 3);
    await heartOnPlayer(page);
    await page.waitForFunction(() => window.__arena.state.player.hp === 4);
    await waitSteps(page, 3);
    expect((await state(page)).player.hp).toBe(4);

    await control(page, 'grantGiftMod', 'glass-cannon');
    await waitSteps(page, 2);
    let s = await state(page);
    expect(s.player.maxHp).toBe(2);
    expect(s.player.hp).toBe(2);
    await heartOnPlayer(page);
    await waitSteps(page, 6);
    s = await state(page);
    expect(s.player.hp).toBe(2);
    expect(s.heal.picked).toBe(1);
    await control(page, 'setPlayerHp', 1);
    await page.waitForFunction(() => window.__arena.state.player.hp === 2);
    expect((await state(page)).heal.picked).toBe(2);
  });

  test(`the heart does not touch the shield and vanishes after its lifetime on ${renderer}`, async ({
    page,
  }) => {
    await start(page, renderer);
    await control(page, 'setPlayerHp', 2);
    await control(page, 'grantShield');
    const before = (await state(page)).player.shield;
    await heartOnPlayer(page);
    await page.waitForFunction(() => window.__arena.state.player.hp === 3);
    const after = (await state(page)).player.shield;
    expect(after.active).toBe(true);
    expect(after.hits).toBe(before.hits);

    // An uncollected heart disappears on its own (6 s of game time).
    await control(page, 'setPlayerHp', 2);
    await control(page, 'placePlayer', 20, 20);
    expect(await control(page, 'spawnHeal')).toBe(true);
    await page.waitForFunction(() => window.__arena.state.heal.out === false, null, {
      timeout: 20000,
    });
    expect((await state(page)).player.hp).toBe(2);
  });
}

// Owner rules (OD-033) on the real wave plan.
async function startWave(page, seed, renderer = 'canvas') {
  await page.goto(`${BASE_QUERY}&renderer=${renderer}&quality=high&seed=${seed}`);
  await waitForHook(page);
  await control(page, 'startRun', { startWave: 1 });
  await page.waitForFunction(() => window.__arena.state?.player);
  await control(page, 'holdSpawns');
  await control(page, 'clearEnemies');
  await waitSteps(page, 2);
}
const heartOut = (page) => page.waitForFunction(() => window.__arena.state.heal.out === true);

test('the first heart comes 20-25 s into a wave that rolled one, and one is taken per wave', async ({
  page,
}) => {
  test.setTimeout(60000);
  let due = null;
  for (let seed = 1; seed <= 12 && due === null; seed++) {
    await startWave(page, seed);
    const s = await state(page);
    if (s.heal.plan?.enabled)
      due = { seed, at: s.t + s.heal.plan.dueInMs, left: s.heal.plan.dueInMs };
  }
  expect(due, 'some seed in 1-12 rolls a heart for wave 1').not.toBeNull();
  // The plan was drawn at the wave start, a few hundred ms before this read.
  expect(due.left).toBeGreaterThan(19000);
  expect(due.left).toBeLessThanOrEqual(25000);
  await control(page, 'setPendingSpawns', 6);
  await control(page, 'setPlayerHp', 2);
  await page.waitForFunction(() => window.__arena.state.heal.out === true, null, {
    timeout: 30000,
  });
  const seen = await state(page);
  expect(seen.t).toBeGreaterThanOrEqual(due.at);
  expect(seen.t).toBeLessThan(due.at + 400);
  const heart = seen.pickups.find((p) => p.kind === 'heal');
  await control(page, 'placePlayer', heart.x, heart.y);
  await page.waitForFunction(() => window.__arena.state.player.hp === 3);
  const after = await state(page);
  expect(after.heal.plan).toMatchObject({ taken: true, dueInMs: null });
  // Hurt again and wait: no second heart this wave.
  await control(page, 'setPlayerHp', 1);
  await waitSteps(page, 40);
  expect((await state(page)).heal).toMatchObject({ spawned: 1, picked: 1, out: false });
});

test('a missed heart comes again 20-25 s after it vanished', async ({ page }) => {
  test.setTimeout(40000);
  await startWave(page, 3);
  await control(page, 'setHealPlan', { enabled: true, delayMs: 300, pending: 6 });
  await control(page, 'setPlayerHp', 2);
  await control(page, 'placePlayer', 20, 20);
  await heartOut(page);
  await page.waitForFunction(() => window.__arena.state.heal.out === false, null, {
    timeout: 12000,
  });
  const s = await state(page);
  expect(s.heal).toMatchObject({ spawned: 1, picked: 0 });
  expect(s.heal.plan.dueInMs).toBeGreaterThan(19000);
  expect(s.heal.plan.dueInMs).toBeLessThanOrEqual(25000);
});

test('no heart at 3 or fewer enemies left, nor in a wave that rolled no', async ({ page }) => {
  await startWave(page, 5);
  await control(page, 'setPlayerHp', 2);
  await control(page, 'setHealPlan', { enabled: true, delayMs: 300, pending: 3 });
  await waitSteps(page, 30);
  let s = await state(page);
  expect(s.heal).toMatchObject({ spawned: 0, out: false });
  expect(s.heal.plan.dueInMs).toBeGreaterThan(19000); // nothing saved up: re-rolled
  await control(page, 'setHealPlan', { enabled: false, delayMs: 300, pending: 9 });
  await waitSteps(page, 30);
  s = await state(page);
  expect(s.heal).toMatchObject({ spawned: 0, out: false });
  await control(page, 'setHealPlan', { enabled: true, delayMs: 300, pending: 4 });
  await heartOut(page);
});

test('pausing past the due time does not drain the heart delay', async ({ page }) => {
  await startWave(page, 3);
  await control(page, 'setPlayerHp', 2);
  await control(page, 'setHealPlan', { enabled: true, delayMs: 3000, pending: 6 });
  await control(page, 'togglePause');
  await page.waitForTimeout(4500); // past the 3 s due time
  await control(page, 'togglePause');
  const s = await state(page);
  expect(s.heal.out).toBe(false);
  // Still about 3 s to go (a frame or two may have run since the resume).
  expect(s.heal.plan.dueInMs).toBeGreaterThan(2800);
  expect(s.heal.plan.dueInMs).toBeLessThanOrEqual(3000);
  await heartOut(page);
});
