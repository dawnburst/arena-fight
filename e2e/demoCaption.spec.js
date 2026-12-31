import { E2E_QUERY, expect, test } from './fixtures.js';

// AF-0323: the Monsters demo caption sits below the centred coin counter and
// stays centred and clear of the HUD after a resize.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const CAPTION = /^DEMO: /;

async function startDemo(browser, baseURL, opts) {
  const context = await browser.newContext(opts);
  const page = await context.newPage();
  await page.goto(`${baseURL}${E2E_QUERY}&seed=7`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.__arena?.activeSceneKeys?.length > 0, null, {
    timeout: 30_000,
  });
  await wait(800);
  await page.evaluate(() =>
    window.__arena.control.startScene('GameScene', {
      demo: true,
      demoEnemyId: 'swarmer',
      returnScene: 'MonstersScene',
      returnData: {},
    }),
  );
  await page.waitForFunction(
    (re) => window.__arena.textLayout().texts.some((t) => new RegExp(re).test(t.text)),
    CAPTION.source,
    { timeout: 15_000 },
  );
  await wait(300);
  return { context, page };
}

async function assertClear(page) {
  const layout = await page.evaluate(() => window.__arena.textLayout());
  const icons = await page.evaluate(() => window.__arena.hudIcons());
  const cap = layout.texts.find((t) => CAPTION.test(t.text));
  expect(cap, 'caption present').toBeTruthy();
  for (const t of layout.texts) {
    if (t === cap || t.scene !== cap.scene || !t.text.trim()) continue;
    expect(hit(cap, t), `caption overlaps "${t.text}"`).toBe(false);
  }
  expect(hit(cap, icons.coinIcon), 'caption overlaps coin icon').toBe(false);
  expect(hit(cap, icons.coinText), 'caption overlaps coin number').toBe(false);
  for (const h of icons.hearts) expect(hit(cap, h), 'caption overlaps a heart').toBe(false);
  for (const b of layout.buttons)
    expect(hit(cap, b), `caption overlaps button ${b.id}`).toBe(false);
  return cap;
}

test('demo caption clears the HUD on desktop', async ({ browser, baseURL }) => {
  const { context, page } = await startDemo(browser, baseURL, {
    viewport: { width: 800, height: 600 },
  });
  const cap = await assertClear(page);
  expect(cap.x + cap.w / 2).toBeCloseTo(400, -1);
  await context.close();
});

test('demo caption clears the HUD and re-centres after a resize on touch', async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await startDemo(browser, baseURL, {
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
  });
  await assertClear(page);
  await page.setViewportSize({ width: 700, height: 390 });
  await wait(900);
  const width = await page.evaluate(() => window.__arena.textLayout().width);
  expect(width).not.toBe(844);
  const cap = await assertClear(page);
  expect(cap.x + cap.w / 2).toBeCloseTo(width / 2, -1);
  await context.close();
});
