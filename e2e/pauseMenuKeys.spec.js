import { expect, pressKey, test, waitSteps } from './fixtures.js';

// AF-0170: the Space that activates RESUME must not also dash, and a held
// Enter (auto-repeat) must not repeat pause-menu actions.

const state = (game) => game.page.evaluate(() => window.__arena.state);
const paused = (game) => game.page.evaluate(() => window.__arena.control.probePause().paused);
const setting = (game, name) =>
  game.page.evaluate((n) => window.__arena.save.settings[n] !== false, name);

async function startRun(game) {
  await game.page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
  await game.waitForScene('GameScene');
  await game.page.evaluate(() => window.__arena.control.clearEnemies());
  await game.page.waitForFunction(() => window.__arena.state?.player?.dashReady === true);
}

async function pauseWithP(game) {
  await pressKey(game.page, 'p');
  await game.page.waitForFunction(() => window.__arena.control.probePause().paused === true);
}

async function waitResumed(game) {
  await game.page.waitForFunction(() => window.__arena.control.probePause().paused === false);
}

// dashReady must stay true for 300 ms after the resume.
async function expectNoDash(game) {
  const t0 = Date.now();
  while (Date.now() - t0 < 300) {
    expect((await state(game)).player.dashReady).toBe(true);
    await game.page.waitForTimeout(30);
  }
}

// One event per evaluate with a short gap: Phaser drains its key queue once per
// frame, so a same-frame burst is not a faithful auto-repeat.
async function repeatEnter(game, n) {
  for (let i = 0; i < n; i++) {
    await game.page.evaluate(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat: true }));
    });
    await waitSteps(game.page);
  }
}

// Pause, open SETTINGS (third button), then move to `row` (0 MUSIC, 1 SOUND, 2 BACK).
async function openSettingsRow(game, row) {
  await pauseWithP(game);
  await pressKey(game.page, 'ArrowDown');
  await pressKey(game.page, 'ArrowDown');
  await pressKey(game.page, 'Enter');
  for (let i = 0; i < row; i++) await pressKey(game.page, 'ArrowDown');
}

test.describe('pause menu keys', () => {
  test('Space on RESUME resumes without dashing', async ({ game }) => {
    test.setTimeout(60_000);
    await startRun(game);
    await pauseWithP(game);
    await pressKey(game.page, ' ');
    await waitResumed(game);
    await expectNoDash(game);
  });

  test('Space held through an Esc resume does not dash', async ({ game }) => {
    test.setTimeout(60_000);
    await startRun(game);
    await pauseWithP(game);
    // Space on SETTINGS opens it and stays held; Esc backs out, Esc resumes.
    await pressKey(game.page, 'ArrowDown');
    await pressKey(game.page, 'ArrowDown');
    await game.page.keyboard.down(' ');
    await waitSteps(game.page);
    await pressKey(game.page, 'Escape');
    await pressKey(game.page, 'Escape');
    await waitResumed(game);
    await expectNoDash(game);
    await game.page.keyboard.up(' ');
    await waitSteps(game.page); // let a frame see the release
    // A fresh Space after the resume dashes as normal.
    await pressKey(game.page, ' ');
    await game.page.waitForFunction(() => window.__arena.state.player.dashReady === false);
  });

  test('Enter repeats on SETTINGS open it without toggling MUSIC', async ({ game }) => {
    test.setTimeout(60_000);
    await startRun(game);
    const before = await setting(game, 'musicEnabled');
    await openSettingsRow(game, 0);
    await repeatEnter(game, 5);
    await game.page.waitForTimeout(100);
    expect(await setting(game, 'musicEnabled')).toBe(before);
    expect(await paused(game)).toBe(true);
  });

  test('Enter then repeats on MUSIC and SOUND change the setting exactly once', async ({
    game,
  }) => {
    test.setTimeout(60_000);
    await startRun(game);
    for (const [row, name] of [
      [0, 'musicEnabled'],
      [1, 'sfxEnabled'],
    ]) {
      const before = await setting(game, name);
      await openSettingsRow(game, row);
      await pressKey(game.page, 'Enter');
      await repeatEnter(game, 5);
      await game.page.waitForTimeout(100);
      expect(await setting(game, name)).toBe(!before);
      await pressKey(game.page, 'Escape'); // back to the button list
      await pressKey(game.page, 'Escape'); // resume
      await waitResumed(game);
    }
  });

  test('Enter repeats on the settings BACK row stay paused', async ({ game }) => {
    test.setTimeout(60_000);
    await startRun(game);
    await openSettingsRow(game, 2);
    await pressKey(game.page, 'Enter');
    await repeatEnter(game, 5);
    await game.page.waitForTimeout(100);
    expect(await paused(game)).toBe(true);
  });
});
