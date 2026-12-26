import { BASE_QUERY, expect, test, waitForHook, waitSteps } from './fixtures.js';

// AF-0239: the rare healing heart restores 1 HP, never above max HP (including a
// gift's temporary max-HP change), blinks and vanishes after 6 s, and is only
// forced onto the field here (the 90-150 s interval is covered by unit tests).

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
