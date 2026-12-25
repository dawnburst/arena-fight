import { test as base, expect } from '@playwright/test';
import { chromiumLaunchOptions } from '../scripts/lib/browserLaunch.mjs';

// The e2e flag that activates the read-only `window.__arena` hook (src/testHooks.js),
// with the game loop capped at 30 fps to save CPU (AF-0224). Leave `fps` out to
// run uncapped, as harness.spec.js does.
export const BASE_QUERY = '?e2e=1&fps=30';

// AF-0225: `E2E_RENDERER=webgl` (or `canvas`) forces that renderer on the whole
// run; the daily workflow uses it to keep WebGL covered on GPU-less runners.
// Specs that need one renderer build their URL on BASE_QUERY.
export const FORCED_RENDERER = process.env.E2E_RENDERER || null;
if (FORCED_RENDERER && !['webgl', 'canvas'].includes(FORCED_RENDERER)) {
  throw new Error(`E2E_RENDERER must be webgl or canvas, not ${FORCED_RENDERER}`);
}
export const RENDERER_PARAM = FORCED_RENDERER ? `&renderer=${FORCED_RENDERER}` : '';
// What an unforced boot must get, stated by the daily workflow separately from
// E2E_RENDERER, so a job that loses that variable fails instead of passing on Canvas.
const STATED_RENDERER = process.env.E2E_EXPECT_RENDERER || null;
export const E2E_QUERY = `${BASE_QUERY}${RENDERER_PARAM}`;

// The renderer a boot must end up with, from the page's `renderer` parameter.
// `auto` asks for the game's own choice even in a forced run. Null when this
// machine's choice cannot be known in advance (no forced value, not Linux).
export function expectedRenderer(asked, launchOptions = chromiumLaunchOptions()) {
  if (asked === null && STATED_RENDERER) return STATED_RENDERER;
  const wanted = asked ?? 'auto';
  if (wanted !== 'auto') return wanted;
  if (process.platform !== 'linux') return null;
  return launchOptions.args ? 'webgl' : 'canvas';
}

// Records the renderer of every game boot in `context`, read from Phaser's boot
// banner, so a spec that closes its own context is still checked. `visits` gets
// the URL of every game page opened, to notice when no banner was seen.
export function watchBoots(context, boots, visits = []) {
  context.on('request', (request) => {
    if (request.isNavigationRequest() && /[?&]e2e=1/.test(request.url())) {
      visits.push(request.url());
    }
  });
  context.on('console', (msg) => {
    const actual = msg.text().match(/Phaser v[\d.]+ \((WebGL|Canvas|Headless) \|/)?.[1];
    if (!actual) return;
    const asked = new URL(msg.page().url()).searchParams.get('renderer');
    boots.push({ actual: actual.toLowerCase(), asked });
  });
}

// Shared helpers for driving the Phaser game through Playwright. These centralize
// the boot/scene-transition knowledge so individual specs stay declarative.
export const test = base.extend({
  // Every test checks that each game it booted got the renderer it should have,
  // so each CI run proves which renderer it covered.
  boots: [
    async ({ browser, context }, use) => {
      const boots = [];
      const visits = [];
      watchBoots(context, boots, visits);
      const newContext = browser.newContext;
      browser.newContext = async (...args) => {
        const own = await newContext.apply(browser, args);
        watchBoots(own, boots, visits);
        return own;
      };
      await use(boots);
      browser.newContext = newContext;
      if (visits.length) expect(boots, 'no Phaser boot banner was seen').not.toEqual([]);
      for (const { actual, asked } of boots) {
        const want = expectedRenderer(asked);
        if (want) expect(actual, `renderer for renderer=${asked}`).toBe(want);
      }
    },
    { auto: true },
  ],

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

// Waits until the game has stepped `count` more times. The step in progress may
// have read its input already, so two steps are needed to be sure of a whole one.
export async function waitSteps(page, count = 2) {
  const from = await page.evaluate(() => window.__arena.steps);
  await page.waitForFunction((until) => window.__arena.steps >= until, from + count);
}

// Presses a key the way a person does: held for a few frames, then a gap before
// the next event. `keyboard.press` alone sends down and up at once. When several
// key events land in one frame, Phaser replays earlier ones (a cursor moves
// twice) and misses taps read with JustDown (P does not pause). Waiting for game
// steps, not milliseconds, keeps this true when the machine is slow.
export async function pressKey(page, key) {
  await page.keyboard.down(key);
  await waitSteps(page);
  await page.keyboard.up(key);
  await waitSteps(page);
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
