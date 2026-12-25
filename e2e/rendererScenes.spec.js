import { CFG } from '../src/config.js';
import { BASE_QUERY, expect, FORCED_RENDERER, pressKey, test, waitForHook } from './fixtures.js';

// AF-0225: every scene and every boss power without a console or page error, on
// Canvas, or on the renderer a run forces (WebGL in the second daily job).
const RENDERER = FORCED_RENDERER ?? 'canvas';

const control = (page, name, ...args) =>
  page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);

async function openScene(page, key) {
  await control(page, 'startScene', key);
  await page.waitForFunction((k) => window.__arena.activeSceneKeys.join() === k, key);
  await page.waitForTimeout(300);
}

async function press(page, key, times = 1) {
  for (let i = 0; i < times; i++) await pressKey(page, key);
}

async function bootRenderer(page) {
  await page.goto(`${BASE_QUERY}&renderer=${RENDERER}&seed=7`);
  await waitForHook(page);
  await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('IntroScene'));
  await page.locator('#game canvas').click();
  await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('MainMenuScene'));
}

test('every scene runs without errors', async ({ page, errors, boots }) => {
  test.setTimeout(90_000);
  await bootRenderer(page);

  await openScene(page, 'StoreScene');
  await press(page, 'Tab', 3); // weapons, equipment, skins
  await openScene(page, 'LoadoutScene');
  await press(page, 'ArrowDown', 5);
  await press(page, 'ArrowRight');
  await openScene(page, 'SettingsScene');
  await press(page, 'ArrowRight', 2);
  await openScene(page, 'AchievementsScene');
  await press(page, 'Tab', 4);
  await press(page, 'Enter'); // badge details
  await openScene(page, 'MonstersScene');
  await press(page, 'ArrowDown', 2);
  await press(page, 'ArrowRight', 3); // the BOSSES card
  await press(page, 'Enter'); // boss gallery
  await press(page, 'Enter'); // a boss's details
  await press(page, 'b', 2); // back to the monster grid
  await press(page, 'ArrowUp', 2);
  await press(page, 'Enter'); // a monster's details
  await press(page, 'Enter'); // its demo arena
  await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('GameScene'));
  await page.waitForTimeout(1500);
  await openScene(page, 'MainMenuScene');

  await control(page, 'startRun', { startWave: 1 });
  await page.waitForFunction(() => window.__arena.state?.enemyCount > 0);
  await control(page, 'input', { moveX: 1, moveY: 0, aim: 0, fire: true });
  await page.waitForTimeout(3000);
  await control(page, 'togglePause');
  await page.waitForTimeout(300);
  await control(page, 'togglePause');

  expect(boots.map((b) => b.actual)).toEqual([RENDERER]);
  expect(errors.messages).toEqual([]);
});

test('a boss wave runs every boss power without errors', async ({ page, errors, boots }) => {
  test.setTimeout(90_000);
  await bootRenderer(page);
  await control(page, 'startRun', { startWave: CFG.boss.everyNWaves * 3 });
  await page.waitForFunction(() => window.__arena.state?.boss, null, { timeout: 30_000 });
  // Keep the player alive through all of it.
  await page.evaluate(() => setInterval(() => window.__arena.control.setPlayerHp(3), 100));

  for (const power of Object.keys(CFG.boss.powers)) {
    expect(await control(page, 'castBossPower', power), power).toBe(true);
    await page.waitForTimeout(1200);
  }

  const state = await page.evaluate(() => window.__arena.state);
  expect(state.boss).not.toBeNull();
  expect(state.gameOver).toBe(false);
  expect(boots.map((b) => b.actual)).toEqual([RENDERER]);
  expect(errors.messages).toEqual([]);
});
