import { expect, test } from './fixtures.js';

// AF-0136: Store tab/selection and Loadout cursor survive a touch resize
// (URL-bar collapse), but a fresh entry from the menu opens at the defaults.
const MOBILE = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };

async function boot(browser, baseURL) {
  const context = await browser.newContext(MOBILE);
  const page = await context.newPage();
  await page.goto(`${baseURL}?e2e=1&seed=7`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.__arena?.activeSceneKeys?.length > 0, null, {
    timeout: 30_000,
  });
  return { context, page };
}

const open = async (page, scene) => {
  await page.evaluate((s) => window.__arena.control.startScene(s, {}), scene);
  await page.waitForFunction((s) => window.__arena.activeSceneKeys.includes(s), scene);
  await page.waitForTimeout(600);
};
const texts = (page) =>
  page.evaluate(() => {
    const l = window.__arena.textLayout();
    return (l.texts || l).map((t) => t.text);
  });
const resize = async (page, h) => {
  await page.setViewportSize({ width: 844, height: h });
  await page.waitForTimeout(900);
};

test('Store keeps its tab across a resize (EQUIPMENT and SKINS)', async ({ browser, baseURL }) => {
  const { context, page } = await boot(browser, baseURL);
  for (const [presses, label] of [
    [1, '[ EQUIPMENT ]'],
    [2, '[ SKINS ]'],
  ]) {
    await open(page, 'StoreScene');
    for (let i = 0; i < presses; i++) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(200);
    expect(await texts(page)).toContain(label);
    await resize(page, 334);
    expect(await texts(page)).toContain(label);
    await resize(page, 390);
    expect(await texts(page)).toContain(label);
  }
  await context.close();
});

test('Loadout keeps its cursor across a resize', async ({ browser, baseURL }) => {
  const { context, page } = await boot(browser, baseURL);
  await open(page, 'LoadoutScene');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(200);
  const marked = async () => (await texts(page)).filter((t) => t.includes('▶'));
  const before = await marked();
  expect(before.join('|')).toContain('EQUIPMENT 1');
  await resize(page, 334);
  expect(await marked()).toEqual(before);
  await context.close();
});

test('fresh entry opens at the defaults after visiting another tab', async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await boot(browser, baseURL);
  await open(page, 'StoreScene');
  await page.keyboard.press('ArrowRight');
  await resize(page, 334);
  await open(page, 'StoreScene');
  expect(await texts(page)).toContain('[ WEAPONS ]');
  await open(page, 'LoadoutScene');
  await page.keyboard.press('ArrowDown');
  await resize(page, 390);
  await open(page, 'LoadoutScene');
  const marked = (await texts(page)).filter((t) => t.includes('▶')).join('|');
  expect(marked).toContain('WEAPON 1');
  await context.close();
});

// AF-0153: Achievements keeps its category, cursor and open popup on a resize.
test('Achievements keeps category, cursor and popup across a resize', async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await boot(browser, baseURL);
  await open(page, 'AchievementsScene');
  await page.keyboard.press('Tab');
  await page.waitForTimeout(200);
  expect(await texts(page)).toContain('[ Progression ]');
  const tiles = async () => (await texts(page)).filter((t) => !t.startsWith('[')).join('|');
  await resize(page, 334);
  expect(await texts(page)).toContain('[ Progression ]');
  const before = await tiles();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  expect(await texts(page)).toContain('tap / B to close');
  await resize(page, 390);
  expect(await texts(page)).toContain('[ Progression ]');
  expect(await texts(page)).toContain('tap / B to close');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  expect(await texts(page)).not.toContain('tap / B to close');
  expect(await tiles()).toBe(before);
  // Fresh entry after the resized visit opens at the defaults.
  await open(page, 'AchievementsScene');
  expect(await texts(page)).not.toContain('[ Progression ]');
  expect(await texts(page)).not.toContain('tap / B to close');
  await context.close();
});

// AF-0158: Monsters keeps its screen and cursor across a resize and a DEMO round trip.
const press = async (page, key, n = 1) => {
  for (let i = 0; i < n; i++) await page.keyboard.press(key);
  await page.waitForTimeout(250);
};
const inScene = (page, s) => page.evaluate((k) => window.__arena.activeSceneKeys.includes(k), s);

test('Monsters keeps the main grid cursor across a resize', async ({ browser, baseURL }) => {
  const { context, page } = await boot(browser, baseURL);
  await open(page, 'MonstersScene');
  await press(page, 'ArrowRight', 6);
  await resize(page, 334);
  expect(await texts(page)).toContain('select a monster to inspect its power');
  await press(page, 'Enter');
  expect(await texts(page)).toContain('Poison Slime');
  await context.close();
});

test('Monsters keeps BOSSES and a boss detail across a resize', async ({ browser, baseURL }) => {
  const { context, page } = await boot(browser, baseURL);
  await open(page, 'MonstersScene');
  await press(page, 'ArrowDown', 2);
  await press(page, 'ArrowRight', 3);
  await press(page, 'Enter');
  await press(page, 'ArrowRight', 2);
  expect(await texts(page)).toContain('select a boss to inspect its power');
  await resize(page, 334);
  expect(await texts(page)).toContain('select a boss to inspect its power');
  await press(page, 'Enter');
  expect(await texts(page)).toContain('boss details');
  const name = (await texts(page)).find((t) => t.startsWith('The '));
  await resize(page, 390);
  expect(await texts(page)).toContain('boss details');
  expect(await texts(page)).toContain(name);
  await press(page, 'Escape');
  expect(await texts(page)).toContain('select a boss to inspect its power');
  await press(page, 'Enter');
  expect(await texts(page)).toContain(name);
  await press(page, 'Escape');
  await press(page, 'Escape');
  expect(await texts(page)).toContain('select a monster to inspect its power');
  await press(page, 'Enter'); // BOSSES tile is still selected
  expect(await texts(page)).toContain('select a boss to inspect its power');
  await context.close();
});

test('Monsters keeps a monster detail across a resize and a DEMO round trip', async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await boot(browser, baseURL);
  await open(page, 'MonstersScene');
  await press(page, 'ArrowRight');
  await press(page, 'Enter');
  expect(await texts(page)).toContain('Tank');
  await resize(page, 334);
  expect(await texts(page)).toContain('monster details');
  expect(await texts(page)).toContain('Tank');
  await press(page, 'Enter'); // DEMO
  await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('GameScene'));
  await page.waitForTimeout(600);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('MonstersScene'));
  await page.waitForTimeout(600);
  expect(await inScene(page, 'GameScene')).toBe(false);
  expect(await texts(page)).toContain('monster details');
  expect(await texts(page)).toContain('Tank');
  await press(page, 'Escape');
  await press(page, 'Enter');
  expect(await texts(page)).toContain('Tank');
  await context.close();
});
