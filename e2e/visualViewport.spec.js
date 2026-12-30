import { expect, RENDERER_PARAM, test } from './fixtures.js';

// AF-0193: on iOS/iPadOS the layout viewport (innerWidth/innerHeight, 100vh)
// includes the area under the browser toolbars, so the visible area is smaller.
// WebKit emulation cannot reproduce a toolbar, so this stubs `window.visualViewport`
// (smaller than the window) and checks the FIT canvas follows the *visible* area,
// including when only the visual viewport changes (no window resize).
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const DEVICES = {
  iphone: { window: { width: 844, height: 390 }, visible: { width: 760, height: 340 } },
  ipad: { window: { width: 1180, height: 820 }, visible: { width: 1100, height: 700 } },
};

async function boot(browser, baseURL, dev) {
  const context = await browser.newContext({
    viewport: dev.window,
    isMobile: true,
    hasTouch: true,
  });
  await context.addInitScript((visible) => {
    const target = new EventTarget();
    const vv = {
      width: visible.width,
      height: visible.height,
      offsetLeft: 0,
      offsetTop: 0,
      scale: 1,
      addEventListener: target.addEventListener.bind(target),
      removeEventListener: target.removeEventListener.bind(target),
    };
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
    window.__setVisible = (w, h) => {
      vv.width = w;
      vv.height = h;
      target.dispatchEvent(new Event('resize'));
    };
  }, dev.visible);
  const page = await context.newPage();
  await page.goto(`${baseURL}?e2e=1&seed=7${RENDERER_PARAM}`);
  await page.waitForFunction(() => window.__arena?.activeSceneKeys?.length > 0, null, {
    timeout: 30_000,
  });
  await wait(800);
  return { context, page };
}

async function canvasRect(page) {
  return page.evaluate(() => {
    const r = document.querySelector('#game canvas').getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  });
}

function expectFills(rect, vis) {
  const w = rect.right - rect.left;
  const h = rect.bottom - rect.top;
  expect(rect.left).toBeGreaterThanOrEqual(-1);
  expect(rect.top).toBeGreaterThanOrEqual(-1);
  expect(rect.right).toBeLessThanOrEqual(vis.width + 2);
  expect(rect.bottom).toBeLessThanOrEqual(vis.height + 2);
  // No side bars (aspect inside the clamp range): both axes fill the visible area.
  expect(Math.abs(w - vis.width)).toBeLessThanOrEqual(2);
  expect(Math.abs(h - vis.height)).toBeLessThanOrEqual(2);
}

for (const [name, dev] of Object.entries(DEVICES)) {
  test(`touch canvas fills the visual viewport (${name})`, async ({ browser, baseURL }) => {
    const { context, page } = await boot(browser, baseURL, dev);
    expectFills(await canvasRect(page), dev.visible);

    // Toolbar shows/hides: only the visual viewport changes, no window resize.
    const next = { width: dev.visible.width, height: dev.visible.height + 40 };
    await page.evaluate(({ w, h }) => window.__setVisible(w, h), {
      w: next.width,
      h: next.height,
    });
    await wait(500);
    expectFills(await canvasRect(page), next);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(
      dev.window.height + 1,
    );
    await context.close();
  });
}
