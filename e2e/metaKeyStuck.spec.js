import { expect, test, waitSteps } from './fixtures.js';

// AF-0288: macOS sends no keyup for a key pressed while Cmd is held, so Cmd+D left
// D "down" and the player walked on its own. Playwright sends real keyups, so the
// lost keyup is simulated: keydown Meta, keydown <key> with metaKey, keyup Meta only.

const state = (page) => page.evaluate(() => window.__arena.state);

async function startRun(game, keysMode) {
  const { page } = game;
  if (keysMode) {
    await page.evaluate(() => window.__arena.control.startScene('SettingsScene'));
    await page.waitForFunction(() =>
      window.__arena.textLayout().texts.some((t) => t.text === 'CONTROLS'),
    );
    await page.keyboard.down('k');
    await waitSteps(page);
    await page.keyboard.up('k');
    await waitSteps(page);
    expect(await page.evaluate(() => window.__arena.save.settings.keyAim)).toBe(true);
  }
  await page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
  await game.waitForScene('GameScene');
  await game.waitForState(() => window.__arena.state?.player?.dashReady === true);
  await page.evaluate(() => {
    window.__arena.control.holdSpawns();
    window.__arena.control.clearEnemies();
    window.__arena.control.placePlayer(200, 300);
  });
}

// Dispatches the lost-keyup sequence on window, where Phaser listens.
function cmdChord(page, key, code, keyCode) {
  return page.evaluate(
    ({ key, code, keyCode }) => {
      const fire = (type, init) => window.dispatchEvent(new KeyboardEvent(type, init));
      fire('keydown', { key: 'Meta', code: 'MetaLeft', keyCode: 91, metaKey: true });
      fire('keydown', { key, code, keyCode, metaKey: true });
      fire('keyup', { key: 'Meta', code: 'MetaLeft', keyCode: 91 });
    },
    { key, code, keyCode },
  );
}

test.describe('Meta keyup clears stuck keys', () => {
  test('Cmd+D then Meta keyup: no drift', async ({ game }) => {
    test.setTimeout(60_000);
    const { page } = game;
    await startRun(game, false);
    await waitSteps(page, 3);
    const x0 = (await state(page)).player.x;
    await cmdChord(page, 'd', 'KeyD', 68);
    await page.waitForTimeout(1000);
    const drift = Math.abs((await state(page)).player.x - x0);
    console.log(`AF-0288 movement drift: ${drift.toFixed(1)} px`);
    expect(drift).toBeLessThanOrEqual(10);
  });

  test('Keys mode: Cmd+ArrowRight then Meta keyup: no shots, no drift', async ({ game }) => {
    test.setTimeout(60_000);
    const { page } = game;
    await startRun(game, true);
    await waitSteps(page, 3);
    const s0 = await state(page);
    await cmdChord(page, 'ArrowRight', 'ArrowRight', 39);
    await page.waitForTimeout(1000);
    const s1 = await state(page);
    const drift = Math.abs(s1.player.x - s0.player.x);
    const shots = s1.shotsFired - s0.shotsFired;
    console.log(`AF-0288 keys-mode drift: ${drift.toFixed(1)} px, shots: ${shots}`);
    expect(shots).toBe(0);
    expect(drift).toBeLessThanOrEqual(10);
  });
});
