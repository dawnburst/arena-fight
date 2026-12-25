import { E2E_QUERY, expect, test } from './fixtures.js';

// AF-0110: Store/Monsters small text is boosted on touch (menuFontScale, cap
// 1.3) and recomputed once per restart-on-resize; desktop stays unscaled.
const MOBILE = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };

// Polls until the scene's text has the expected font size (no fixed waits).
async function waitForFont(page, scene, text, expected) {
  await page.waitForFunction(
    ([sc, tx, exp]) =>
      window.__arena
        .textLayout()
        .texts.some((t) => t.scene === sc && t.text === tx && Number.parseFloat(t.fs) === exp),
    [scene, text, expected],
    { timeout: 10_000 },
  );
}

async function fontOf(page, scene, text) {
  const layout = await page.evaluate(() => window.__arena.textLayout());
  const hit = layout.texts.find((t) => t.scene === scene && t.text === text);
  expect(hit, `${scene} text "${text}"`).toBeTruthy();
  return Number.parseFloat(hit.fs);
}

test('touch Store row text is scaled once and recomputed on resize', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext(MOBILE);
  const page = await context.newPage();
  await page.goto(`${baseURL}${E2E_QUERY}&seed=7`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.__arena?.activeSceneKeys?.length > 0, null, {
    timeout: 30_000,
  });
  await page.evaluate(() => window.__arena.control.startScene('StoreScene'));
  await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('StoreScene'));

  for (const [w, h] of [
    [844, 390],
    [640, 360],
    [1024, 768],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    const exp = (info) => Math.round(14 * Math.min(1.3, Math.max(1, 600 / info.displayHeight)));
    await page.waitForFunction(
      () => {
        const i = window.__arena.viewportInfo();
        const e = Math.round(14 * Math.min(1.3, Math.max(1, 600 / i.displayHeight)));
        return window.__arena
          .textLayout()
          .texts.some(
            (t) => t.scene === 'StoreScene' && t.text === 'Pistol' && Number.parseFloat(t.fs) === e,
          );
      },
      null,
      { timeout: 10_000 },
    );
    const info = await page.evaluate(() => window.__arena.viewportInfo());
    expect(await fontOf(page, 'StoreScene', 'Pistol')).toBe(exp(info));
  }
  await context.close();
});

test('desktop Store row text stays 14px', async ({ page, baseURL }) => {
  await page.goto(`${baseURL}${E2E_QUERY}&seed=7`);
  await page.waitForFunction(() => window.__arena?.activeSceneKeys?.length > 0, null, {
    timeout: 30_000,
  });
  await page.evaluate(() => window.__arena.control.startScene('StoreScene'));
  await waitForFont(page, 'StoreScene', 'Pistol', 14);
  expect(await fontOf(page, 'StoreScene', 'Pistol')).toBe(14);
});
