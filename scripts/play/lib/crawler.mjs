// Menu / UI crawler (docs/autodev/DESIGN.md §5.4–5.5): visits every scene and
// key UI state at a viewport, screenshots it, and flags overlapping or
// off-canvas text using the hook's text layout (no vision tokens needed), plus
// objects drawing the missing-texture placeholder and assets that fail to load.

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { findLayoutIssues, missingTextureIssues } from './issues.mjs';
import { VIEWPORTS } from './names.mjs';
import { holdKey, pauseCycle, pollUntil } from './pageWait.mjs';
import { installHarnessRuntime } from './runtime.js';
import { bootPage, watchAssetFailures } from './session.mjs';
import { captureSpriteSheet } from './sprites.mjs';

export async function crawl(browser, url, { viewport = 'desktop', shotsDir, seed = 1 }) {
  const context = await browser.newContext(VIEWPORTS[viewport] || VIEWPORTS.desktop);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e.message || e)));
  const assetFailures = watchAssetFailures(page, url);
  const shots = [];
  const issues = [];
  const visited = [];
  mkdirSync(shotsDir, { recursive: true });

  const settle = (ms = 1200) => page.clock.runFor(ms);
  const capture = async (state) => {
    const file = join(shotsDir, `crawl_${viewport}__${state}.png`);
    await page.screenshot({ path: file });
    shots.push(file);
    visited.push(state);
    const { layout, missing } = await page.evaluate(() => ({
      layout: window.__arena.textLayout(),
      missing: window.__arena.missingTextures(),
    }));
    issues.push(...findLayoutIssues(layout, state), ...missingTextureIssues(missing, state));
  };
  const goScene = async (key, data) => {
    await page.evaluate(([k, d]) => window.__arena.control.startScene(k, d), [key, data]);
    await settle();
  };
  const press = async (key) => {
    await page.keyboard.press(key);
    await settle(400);
  };
  const hold = (key) => holdKey(page.keyboard, key, settle);
  const overlayShown = () =>
    page.evaluate(() => window.__arena.textLayout().texts.some((t) => /RESUME/.test(t.text)));
  const waitOverlay = (want) => pollUntil(overlayShown, settle, { want });

  try {
    // Capped at 30 fps to save CPU: the crawl checks layout and art, not timing.
    await bootPage(page, url, `seed=${seed}&fps=30`);
    await settle(800);
    await capture('intro');

    await goScene('MainMenuScene');
    await capture('menu');

    await goScene('StoreScene');
    await capture('store-tab1');
    await press('ArrowRight');
    await capture('store-tab2');
    await press('ArrowRight');
    await capture('store-tab3');

    await goScene('LoadoutScene');
    await capture('loadout');
    await goScene('SettingsScene');
    await capture('settings');
    await goScene('MonstersScene');
    await capture('monsters');
    // A Monsters demo: the sandbox caption must clear the gameplay HUD (AF-0323).
    await goScene('GameScene', {
      demo: true,
      demoEnemyId: 'swarmer',
      returnScene: 'MonstersScene',
      returnData: {},
    });
    await settle(800);
    await capture('monsters-demo');
    await goScene('AchievementsScene');
    await capture('achievements');
    await press('Tab');
    await capture('achievements-tab2');

    // Gameplay HUD, pause menu, a boss, and the game-over screen.
    await page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
    await settle(4000);
    await capture('game-hud');
    // AF-0370: the power bar full (and the ZAP button lit on a phone), then a storm
    // mid-strike on a few staged enemies.
    await page.evaluate(() => window.__arena.control.fillPower());
    await settle(200);
    await capture('game-power-full');
    await page.evaluate(() => {
      const { x, y } = window.__arena.state.player;
      const c = window.__arena.control;
      for (const [dx, dy] of [
        [70, -20],
        [-90, 30],
        [20, 90],
        [-40, -90],
        [130, 60],
      ]) {
        c.spawnFoe('Tank', x + dx, y + dy);
      }
      c.releasePower();
    });
    await settle(180);
    await capture('game-power-storm');
    await settle(800);
    // AF-0368: a kill message up next to the combo text (5 kills in one step).
    await page.evaluate(() => {
      const c = window.__arena.control;
      for (let i = 0; i < 5; i++) c.spawnFoe('Swarmer', 300 + i * 24, 220);
      c.hitFoes(999);
    });
    await settle(200);
    await capture('game-kill-message');
    await pauseCycle({ hold, waitOverlay, capture, issues });

    await page.evaluate(() => window.__arena.control.startRun({ startWave: 10 }));
    for (let i = 0; i < 40; i++) {
      await settle(250);
      if (await page.evaluate(() => !!window.__arena.state?.boss)) break;
    }
    await settle(800);
    await capture('game-boss');

    // Idle bot dies to the boss → game-over details on the main menu.
    await page.evaluate(installHarnessRuntime, { bot: 'idle' });
    for (let i = 0; i < 120; i++) {
      await settle(1000);
      const keys = await page.evaluate(() => window.__arena.activeSceneKeys);
      if (keys.includes('MainMenuScene')) break;
    }
    await settle(1500);
    await capture('game-over');

    // Every skin walking in every direction, for visual review (desktop only:
    // sprites don't depend on the viewport).
    if (viewport === 'desktop') {
      const sheet = await captureSpriteSheet(page, shotsDir);
      shots.push(sheet.file);
      visited.push('sprites');
      issues.push(...sheet.issues);
    }

    pageErrors.push(...(await page.evaluate(() => window.__arena.errors.map((e) => e.msg))));
  } catch (err) {
    pageErrors.push(`crawler: ${err.message || err}`);
  } finally {
    await context.close();
  }
  return {
    viewport,
    visited,
    shots,
    issues,
    errors: [...new Set([...pageErrors, ...assetFailures])],
  };
}
