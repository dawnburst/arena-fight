import { chromium } from '@playwright/test';
import { chromiumLaunchOptions } from '../scripts/lib/browserLaunch.mjs';
import { BASE_QUERY, expect, test, waitForHook, watchBoots } from './fixtures.js';

// AF-0225: Canvas without a real GPU, WebGL with one (src/rendererChoice.js).
// `renderer=auto` keeps the game's own choice in a forced-renderer run too.

const AUTO = `${BASE_QUERY}&renderer=auto`;
const WEBGL = `${BASE_QUERY}&renderer=webgl`;

// Notes every probe context the page asks for, before the game's code runs.
function recordProbes() {
  window.__probes = [];
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attributes) {
    const context = getContext.call(this, type, attributes);
    if (attributes?.failIfMajorPerformanceCaveat) window.__probes.push(context);
    return context;
  };
}

// Boots the game once and reports each probe: null (refused), lost or live.
async function boot(browser, url) {
  const context = await browser.newContext();
  const boots = [];
  watchBoots(context, boots);
  const page = await context.newPage();
  const errors = [];
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
  page.on('pageerror', (err) => errors.push(String(err)));
  await page.addInitScript(recordProbes);
  await page.goto(url);
  await waitForHook(page);
  const probes = await page.evaluate(() =>
    window.__probes.map((gl) => gl && (gl.isContextLost() ? 'lost' : 'live')),
  );
  await context.close();
  return { renderers: boots.map((b) => b.actual), probes, errors };
}

test.describe('renderer choice', () => {
  test.skip(process.platform !== 'linux', 'default headless rendering is only known on Linux');

  test('software WebGL: Canvas is chosen; forced WebGL skips the probe', async ({ baseURL }) => {
    // Playwright's default launch renders WebGL in software, with or without a GPU.
    // The empty args replace the config's GPU flags, which launches here inherit.
    const browser = await chromium.launch({ args: [] });
    try {
      expect(await boot(browser, `${baseURL}${AUTO}`)).toEqual({
        renderers: ['canvas'],
        probes: [null],
        errors: [],
      });
      expect(await boot(browser, `${baseURL}${WEBGL}`)).toEqual({
        renderers: ['webgl'],
        probes: [],
        errors: [],
      });
    } finally {
      await browser.close();
    }
  });

  test('with a GPU: WebGL is chosen and the probe context is released', async ({
    browser,
    baseURL,
  }) => {
    test.skip(!chromiumLaunchOptions().args, 'no GPU on this machine');
    expect(await boot(browser, `${baseURL}${AUTO}`)).toEqual({
      renderers: ['webgl'],
      probes: ['lost'],
      errors: [],
    });
  });
});
