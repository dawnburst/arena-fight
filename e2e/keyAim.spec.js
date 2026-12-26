import { expect, pressKey, test, waitForHook } from './fixtures.js';

// AF-0238: the optional Keys control mode. Mouse (default): arrows move, the
// mouse aims and fires. Keys: WASD moves, the arrows aim and fire in 8
// directions, and the mouse still aims when no arrow is held.

const ROW = { x: 580, y: 50 }; // the CONTROLS row, in game px
const stored = (page) => page.evaluate(() => window.__arena.save.settings.keyAim);
const state = (page) => page.evaluate(() => window.__arena.state);
const rowText = (page) =>
  page.evaluate(() => {
    const texts = window.__arena.textLayout().texts.map((t) => t.text);
    return texts[texts.indexOf('CONTROLS') + 1];
  });

async function openSettings(page) {
  await page.evaluate(() => window.__arena.control.startScene('SettingsScene'));
  await page.waitForFunction(() =>
    window.__arena.textLayout().texts.some((t) => t.text === 'CONTROLS'),
  );
}

async function setKeysMode(page) {
  await openSettings(page);
  await pressKey(page, 'k');
  expect(await stored(page)).toBe(true);
}

async function startRun(game) {
  await game.page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
  await game.waitForScene('GameScene');
  await game.waitForState(() => window.__arena.state?.player?.dashReady === true);
  await game.page.evaluate(() => window.__arena.control.clearEnemies());
  await game.page.evaluate(() => window.__arena.control.placePlayer(400, 300));
}

// Waits for one new shot and returns the aim angle (degrees) it was fired at.
async function holdAndShoot(page, keys) {
  const before = (await state(page)).shotsFired;
  for (const k of keys) await page.keyboard.down(k);
  await page.waitForFunction((n) => window.__arena.state.shotsFired > n, before);
  const s = await state(page);
  for (const k of keys) await page.keyboard.up(k);
  return Math.round((s.player.aim * 180) / Math.PI);
}

test.describe('Keys control mode', () => {
  test('Settings row toggles with K and a click, and survives a reload', async ({ game }) => {
    const { page } = game;
    await openSettings(page);
    expect(await stored(page)).toBe(false);
    expect(await rowText(page)).toBe('MOUSE');
    await pressKey(page, 'k');
    expect(await stored(page)).toBe(true);
    expect(await rowText(page)).toBe('KEYS');
    await page.locator('#game canvas').click({ position: ROW });
    expect(await stored(page)).toBe(false);
    await page.locator('#game canvas').click({ position: ROW });
    expect(await stored(page)).toBe(true);

    await page.reload();
    await waitForHook(page);
    expect(await stored(page)).toBe(true);
    await openSettings(page);
    expect(await rowText(page)).toBe('KEYS');
  });

  test('arrows fire in 8 directions and WASD moves', async ({ game }) => {
    test.setTimeout(60_000);
    const { page } = game;
    await setKeysMode(page);
    await startRun(game);
    expect((await state(page)).keyAim).toBe(true);

    expect(await holdAndShoot(page, ['ArrowRight'])).toBe(0);
    expect(await holdAndShoot(page, ['ArrowDown'])).toBe(90);
    expect(await holdAndShoot(page, ['ArrowLeft'])).toBe(180);
    expect(await holdAndShoot(page, ['ArrowUp'])).toBe(-90);
    expect(await holdAndShoot(page, ['ArrowUp', 'ArrowLeft'])).toBe(-135);
    expect(await holdAndShoot(page, ['ArrowDown', 'ArrowRight'])).toBe(45);

    // Arrows aimed and fired but never moved the player.
    const p = (await state(page)).player;
    expect(Math.abs(p.x - 400)).toBeLessThan(2);
    expect(Math.abs(p.y - 300)).toBeLessThan(2);

    // WASD moves.
    await page.keyboard.down('d');
    await page.waitForFunction(() => window.__arena.state.player.x > 440);
    await page.keyboard.up('d');
  });

  test('releasing the arrows stops firing; the mouse still aims', async ({ game }) => {
    test.setTimeout(60_000);
    const { page } = game;
    await setKeysMode(page);
    await startRun(game);
    await holdAndShoot(page, ['ArrowRight']);
    const shots = (await state(page)).shotsFired;
    // No new shot while idle (mouse button up).
    await page.waitForTimeout(500);
    expect((await state(page)).shotsFired).toBe(shots);

    // Mouse aim with no arrow held: pointer left of the player.
    const box = await page.locator('#game canvas').boundingBox();
    await page.mouse.move(box.x + 100, box.y + 300);
    await page.waitForFunction(
      () => Math.abs(Math.abs(window.__arena.state.player.aim) - Math.PI) < 0.1,
    );
    // Mouse button still fires in Keys mode.
    await page.mouse.down();
    await page.waitForFunction((n) => window.__arena.state.shotsFired > n, shots);
    await page.mouse.up();
  });

  test('pause menu navigation works and arrows do not fire while paused', async ({ game }) => {
    test.setTimeout(60_000);
    const { page } = game;
    await setKeysMode(page);
    await startRun(game);
    await pressKey(page, 'p');
    await page.waitForFunction(() => window.__arena.control.probePause().paused === true);
    const shots = (await state(page)).shotsFired;
    const sel = () => page.evaluate(() => window.__arena.control.probePause().pauseIndex);
    const before = await sel();
    await pressKey(page, 'ArrowDown');
    expect(await sel()).not.toBe(before);
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(400);
    expect((await state(page)).shotsFired).toBe(shots);
    await page.keyboard.up('ArrowRight');
  });
});

test.describe('Mouse control mode (default)', () => {
  test('arrows still move and do not fire', async ({ game }) => {
    test.setTimeout(60_000);
    const { page } = game;
    await startRun(game);
    expect((await state(page)).keyAim).toBe(false);
    const shots = (await state(page)).shotsFired;
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => window.__arena.state.player.x > 440);
    await page.keyboard.up('ArrowRight');
    expect((await state(page)).shotsFired).toBe(shots);
  });
});
