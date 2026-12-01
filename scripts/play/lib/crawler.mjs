// Menu / UI crawler (docs/autodev/DESIGN.md §5.4–5.5): visits every scene and
// key UI state at a viewport, screenshots it, and flags overlapping or
// off-canvas text using the hook's text layout (no vision tokens needed).

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { installHarnessRuntime } from './runtime.js';
import { bootPage, VIEWPORTS } from './session.mjs';

const OVERLAP_MIN_FRACTION = 0.3; // of the smaller box
const OFF_CANVAS_TOLERANCE = 2; // px

function intersectArea(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

// Pure layout check, exported for unit tests.
export function findLayoutIssues(layout, state) {
  const issues = [];
  const { width, height, texts } = layout;
  for (const t of texts) {
    const tol = OFF_CANVAS_TOLERANCE;
    if (t.x < -tol || t.y < -tol || t.x + t.w > width + tol || t.y + t.h > height + tol) {
      issues.push({ state, kind: 'offCanvas', scene: t.scene, a: t.text, box: t });
    }
  }
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i];
      const b = texts[j];
      if (a.scene !== b.scene) continue;
      if (a.text === b.text) continue; // drop shadows / outlines duplicate the label
      const area = intersectArea(a, b);
      const smaller = Math.min(a.w * a.h, b.w * b.h) || 1;
      if (area / smaller >= OVERLAP_MIN_FRACTION) {
        issues.push({ state, kind: 'overlap', scene: a.scene, a: a.text, b: b.text });
      }
    }
  }
  return issues;
}

// Stable identity for an issue, used to diff against the baseline.
export function issueKey(i) {
  return [i.state, i.kind, i.scene, i.a, i.b || ''].join(' | ');
}

export async function crawl(browser, url, { viewport = 'desktop', shotsDir, seed = 1 }) {
  const context = await browser.newContext(VIEWPORTS[viewport] || VIEWPORTS.desktop);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e.message || e)));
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
    const layout = await page.evaluate(() => window.__arena.textLayout());
    issues.push(...findLayoutIssues(layout, state));
  };
  const goScene = async (key, data) => {
    await page.evaluate(([k, d]) => window.__arena.control.startScene(k, d), [key, data]);
    await settle();
  };
  const press = async (key) => {
    await page.keyboard.press(key);
    await settle(400);
  };
  // Hold the key across frames: keydown and keyup in one input flush clear
  // Phaser's JustDown state before the scene polls it (AF-0005).
  const hold = async (key, ms = 100) => {
    await page.keyboard.down(key);
    await settle(ms);
    await page.keyboard.up(key);
    await settle(400);
  };
  const overlayShown = () =>
    page.evaluate(() => window.__arena.textLayout().texts.some((t) => /RESUME/.test(t.text)));
  const waitOverlay = async (want) => {
    for (let i = 0; i < 10; i++) {
      if ((await overlayShown()) === want) return true;
      await settle(100);
    }
    return false;
  };

  try {
    await bootPage(page, url, `seed=${seed}`);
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
    await goScene('AchievementsScene');
    await capture('achievements');
    await press('Tab');
    await capture('achievements-tab2');

    // Gameplay HUD, pause menu, a boss, and the game-over screen.
    await page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
    await settle(4000);
    await capture('game-hud');
    await hold('Escape');
    if (!(await waitOverlay(true))) {
      issues.push({
        state: 'game-paused',
        kind: 'anomaly',
        scene: 'GameScene',
        a: 'pause overlay not shown',
      });
    }
    await capture('game-paused');
    await hold('Escape');
    if (!(await waitOverlay(false))) {
      issues.push({
        state: 'game-paused',
        kind: 'anomaly',
        scene: 'GameScene',
        a: 'pause overlay not dismissed',
      });
    }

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

    pageErrors.push(...(await page.evaluate(() => window.__arena.errors.map((e) => e.msg))));
  } catch (err) {
    pageErrors.push(`crawler: ${err.message || err}`);
  } finally {
    await context.close();
  }
  return { viewport, visited, shots, issues, errors: [...new Set(pageErrors)] };
}
