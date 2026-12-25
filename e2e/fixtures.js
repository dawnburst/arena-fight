import { test as base, expect } from '@playwright/test';

// The e2e flag that activates the read-only `window.__arena` hook (src/testHooks.js),
// with the game loop capped at 30 fps to save CPU (AF-0224). Leave `fps` out to
// run uncapped, as harness.spec.js does.
export const E2E_QUERY = '?e2e=1&fps=30';

// Shared helpers for driving the Phaser game through Playwright. These centralize
// the boot/scene-transition knowledge so individual specs stay declarative.
export const test = base.extend({
  // Collects console errors and uncaught page errors for the duration of a test.
  // Specs can assert `errors.messages` is empty after a flow.
  errors: async ({ page }, use) => {
    const messages = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') messages.push(msg.text());
    });
    page.on('pageerror', (err) => messages.push(String(err)));
    await use({
      get messages() {
        return messages;
      },
    });
  },

  // Navigates to the game with the e2e flag, waits for the hook, and starts from
  // a clean save so persistence tests are isolated.
  game: async ({ page }, use) => {
    await page.goto(E2E_QUERY);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await waitForHook(page);
    await use(makeGame(page));
  },
});

export { expect };

// Presses a key the way a person does: held for a few frames, then a gap before
// the next event. `keyboard.press` alone sends down and up at once. When several
// key events land in one frame, Phaser replays earlier ones (a cursor moves
// twice) and misses taps read with JustDown (P does not pause). 50 ms is longer
// than a frame at the 30 fps cap (33.3 ms), so each event gets its own.
export async function pressKey(page, key) {
  await page.keyboard.press(key, { delay: 50 });
  await page.waitForTimeout(50);
}

// Waits until the `window.__arena` hook is installed and the first scene runs.
// The hook's startRun/startScene stop only running scenes: called while the Intro
// still loads, they leave it alive, and its Space key and 9.2 s timer then open
// the main menu on top of the run.
export async function waitForHook(page) {
  await page.waitForFunction(
    () => window.__arena?.ready === true && window.__arena.activeSceneKeys.length > 0,
    null,
    { timeout: 30_000 },
  );
}

// A small facade over the page that exposes the game's test hook to specs.
function makeGame(page) {
  return {
    page,
    activeScenes: () => page.evaluate(() => window.__arena.activeSceneKeys),
    state: () => page.evaluate(() => window.__arena.state),
    save: () => page.evaluate(() => window.__arena.save),

    // Clicks the canvas to leave the Intro (its registered pointerdown handler)
    // and waits for the main menu. Waits for IntroScene to be active first, so
    // the click is not fired before Intro has registered its handler. The click
    // also focuses the canvas so subsequent keyboard hotkeys reach Phaser input.
    async startMenu() {
      await this.waitForScene('IntroScene');
      await page.locator('#game canvas').click();
      await this.waitForScene('MainMenuScene');
    },

    // Polls until `key` is among the active scenes.
    async waitForScene(key) {
      await page.waitForFunction((k) => window.__arena.activeSceneKeys.includes(k), key, {
        timeout: 30_000,
      });
    },

    // Polls until the browser-side `predicate` returns truthy. The predicate runs
    // in the page and should read `window.__arena.state` itself, e.g.
    // `() => window.__arena.state?.enemyCount > 0`.
    async waitForState(predicate) {
      await page.waitForFunction(predicate, null, { timeout: 30_000 });
    },
  };
}
