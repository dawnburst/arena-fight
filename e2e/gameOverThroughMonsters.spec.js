import { E2E_QUERY, expect, pressKey, test } from './fixtures.js';

// AF-0275: the game-over screen survives a trip through Monsters (BACK, Esc,
// touch BACK, the DEMO round trip and a resize restart), and the badge reveal
// plays only on the first render of that screen.
const GAMEOVER = {
  gameOver: true,
  score: 4321,
  wave: 7,
  kills: 12,
  summary: { kills: 12, killsByType: { swarmer: 12 } },
  newAchievements: ['slayer-1', 'combo-1'],
};
const DESKTOP = { viewport: { width: 800, height: 600 } };
const TOUCH = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };

async function boot(browser, baseURL, options) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await page.goto(`${baseURL}${E2E_QUERY}&seed=7`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.__arena?.activeSceneKeys?.length > 0, null, {
    timeout: 30_000,
  });
  return { context, page };
}
const layout = (page) => page.evaluate(() => window.__arena.textLayout());
const texts = async (page) => (await layout(page)).texts.map((t) => t.text);
const inScene = (page, key) =>
  page.waitForFunction((k) => window.__arena.activeSceneKeys.includes(k), key);
const gameOver = async (page) => {
  await page.evaluate(() => window.__arena.control.addCoins(500));
  await page.evaluate((d) => window.__arena.control.startScene('MainMenuScene', d), GAMEOVER);
  await inScene(page, 'MainMenuScene');
  await page.waitForTimeout(700);
};
const expectGameOver = async (page, labels = ['RETRY']) => {
  const t = await texts(page);
  for (const label of labels) expect(t).toContain(label);
  expect(t).not.toContain('START');
  expect(t.some((x) => /^Wallet: \d+/.test(x))).toBe(true);
  expect(t.join('\n')).toMatch(/4321/);
};
const openMonsters = (page) => openScene(page, 'm', 'MonstersScene');
async function openScene(page, key, scene) {
  await pressKey(page, key);
  await inScene(page, scene);
  await page.waitForTimeout(500);
}
const backToMenu = async (page, key = 'Escape') => {
  await pressKey(page, key);
  await inScene(page, 'MainMenuScene');
  await page.waitForTimeout(500);
};
const tapBack = async (page, y = 47) => {
  const m = await page.evaluate(() => {
    const r = document.querySelector('#game canvas').getBoundingClientRect();
    const g = window.__arena.viewportInfo().game;
    return { x: r.x, y: r.y, sx: r.width / g.width, sy: r.height / g.height, w: g.width };
  });
  // The touch BACK button: 124x46 at (width - 138, 24).
  await page.touchscreen.tap(m.x + (m.w - 76) * m.sx, m.y + y * m.sy);
};
const badgeStates = async (page) =>
  (await layout(page)).badges.map((b) => ({ w: b.w, alpha: b.alpha, tint: b.tint }));
// Reads the badges in the same call that first sees them, so a slow machine
// cannot miss the state right after create.
const firstBadges = async (page) => {
  const handle = await page.waitForFunction(() => {
    const { badges } = window.__arena.textLayout();
    return badges.length === 2 && badges.map((b) => ({ w: b.w, alpha: b.alpha, tint: b.tint }));
  });
  return handle.jsonValue();
};

test('M then Esc returns to the same game-over screen', async ({ browser, baseURL }) => {
  const { context, page } = await boot(browser, baseURL, DESKTOP);
  await gameOver(page);
  await expectGameOver(page);
  await openMonsters(page);
  await backToMenu(page);
  await expectGameOver(page);
  await context.close();
});

test('with a checkpoint the game-over screen keeps CONTINUE and NEW GAME', async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await boot(browser, baseURL, DESKTOP);
  await page.evaluate(() =>
    localStorage.setItem(
      'arenaFight.save.v1',
      JSON.stringify({ version: 6, progress: { checkpointWave: 10 } }),
    ),
  );
  await page.reload();
  await page.waitForFunction(() => window.__arena?.activeSceneKeys?.length > 0);
  await gameOver(page);
  const labels = (await texts(page)).filter((t) => ['CONTINUE', 'NEW GAME', 'RETRY'].includes(t));
  await openMonsters(page);
  await backToMenu(page);
  const after = (await texts(page)).filter((t) => ['CONTINUE', 'NEW GAME', 'RETRY'].includes(t));
  expect(after).toEqual(labels);
  expect(after.length).toBeGreaterThan(0);
  await expectGameOver(page, after);
  await context.close();
});

test('touch BACK from Monsters returns to the game-over screen', async ({ browser, baseURL }) => {
  const { context, page } = await boot(browser, baseURL, TOUCH);
  await gameOver(page);
  await openMonsters(page);
  await tapBack(page);
  await inScene(page, 'MainMenuScene');
  await page.waitForTimeout(500);
  await expectGameOver(page);
  await context.close();
});

test('a Monsters resize restart keeps the game-over data', async ({ browser, baseURL }) => {
  const { context, page } = await boot(browser, baseURL, TOUCH);
  await gameOver(page);
  await openMonsters(page);
  await page.setViewportSize({ width: 844, height: 334 });
  await page.waitForTimeout(900);
  await backToMenu(page);
  await expectGameOver(page);
  await context.close();
});

test('Monsters detail, DEMO and back, back, back keep the game-over data', async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await boot(browser, baseURL, DESKTOP);
  await gameOver(page);
  await openMonsters(page);
  await pressKey(page, 'Enter'); // open the detail view
  await page.waitForTimeout(400);
  await pressKey(page, 'Enter'); // DEMO
  await inScene(page, 'GameScene');
  await page.waitForTimeout(800);
  await pressKey(page, 'Escape'); // leave the demo
  await inScene(page, 'MonstersScene');
  await page.waitForTimeout(500);
  await pressKey(page, 'Escape'); // detail -> grid
  await page.waitForTimeout(300);
  await backToMenu(page); // grid -> menu
  await expectGameOver(page);
  await context.close();
});

test('from the idle menu Monsters still returns to the showcase and START', async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await boot(browser, baseURL, DESKTOP);
  await page.evaluate(() => window.__arena.control.startScene('MainMenuScene', {}));
  await inScene(page, 'MainMenuScene');
  await page.waitForTimeout(500);
  await openMonsters(page);
  await backToMenu(page);
  const t = await texts(page);
  expect(t).toContain('START');
  expect(t).not.toContain('RETRY');
  await context.close();
});

test('the badge reveal plays once, not after Store or Monsters', async ({ browser, baseURL }) => {
  const { context, page } = await boot(browser, baseURL, DESKTOP);
  await page.evaluate(() => window.__arena.control.addCoins(500));
  await page.evaluate((d) => window.__arena.control.startScene('MainMenuScene', d), GAMEOVER);
  await inScene(page, 'MainMenuScene');
  // First render: the badges pop in from nothing and start grey.
  expect((await firstBadges(page)).some((b) => b.w === 0 || b.alpha < 1)).toBe(true);
  await expect
    .poll(async () => (await badgeStates(page)).every((b) => b.alpha === 1), { timeout: 10_000 })
    .toBe(true);
  for (const [key, back] of [
    ['s', 'b'],
    ['m', 'Escape'],
  ]) {
    await pressKey(page, key);
    await page.waitForTimeout(500);
    await pressKey(page, back);
    await inScene(page, 'MainMenuScene');
    for (const b of await firstBadges(page)) {
      expect(b.w).toBeGreaterThan(0);
      expect(b).toMatchObject({ alpha: 1, tint: 0xffffff });
    }
  }
  await context.close();
});

// Settings (no code change needed: a bare start() keeps the scene's data).
const openSettings = (page) => openScene(page, 'o', 'SettingsScene');

test('O then Esc returns to the same game-over screen', async ({ browser, baseURL }) => {
  const { context, page } = await boot(browser, baseURL, DESKTOP);
  await gameOver(page);
  await openSettings(page);
  await backToMenu(page);
  await expectGameOver(page);
  await context.close();
});

test('touch BACK from Settings returns to the game-over screen', async ({ browser, baseURL }) => {
  const { context, page } = await boot(browser, baseURL, TOUCH);
  await gameOver(page);
  await openSettings(page);
  await tapBack(page, 41);
  await inScene(page, 'MainMenuScene');
  await page.waitForTimeout(500);
  await expectGameOver(page);
  await context.close();
});

test('a Settings resize restart keeps the game-over data', async ({ browser, baseURL }) => {
  const { context, page } = await boot(browser, baseURL, TOUCH);
  await gameOver(page);
  await openSettings(page);
  await page.setViewportSize({ width: 844, height: 334 });
  await page.waitForTimeout(900);
  await backToMenu(page);
  await expectGameOver(page);
  await context.close();
});

test('from the idle menu Settings still returns to START', async ({ browser, baseURL }) => {
  const { context, page } = await boot(browser, baseURL, DESKTOP);
  await page.evaluate(() => window.__arena.control.startScene('MainMenuScene', {}));
  await inScene(page, 'MainMenuScene');
  await page.waitForTimeout(500);
  await openSettings(page);
  await backToMenu(page);
  const t = await texts(page);
  expect(t).toContain('START');
  expect(t).not.toContain('RETRY');
  await context.close();
});
