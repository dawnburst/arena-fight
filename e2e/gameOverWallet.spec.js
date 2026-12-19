import { expect, test } from './fixtures.js';

// AF-0152: the game-over "Wallet: N" line is the live balance, so it follows
// Store purchases and resets instead of replaying the death-time snapshot.
const GAMEOVER = { gameOver: true, score: 100, wave: 3, kills: 5, walletSaved: 1000, summary: {} };

async function boot(browser, baseURL) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${baseURL}?e2e=1&seed=7`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.__arena?.activeSceneKeys?.length > 0, null, {
    timeout: 30_000,
  });
  return { context, page };
}
const texts = (page) =>
  page.evaluate(() => {
    const l = window.__arena.textLayout();
    return (l.texts || l).map((t) => t.text);
  });
const inScene = (page, key) =>
  page.waitForFunction((k) => window.__arena.activeSceneKeys.includes(k), key);
const storedWallet = (page) =>
  page.evaluate(() => {
    for (const k of Object.keys(localStorage)) {
      const v = JSON.parse(localStorage.getItem(k));
      if (v && typeof v.wallet === 'number') return v.wallet;
    }
    return null;
  });
const walletLine = async (page) => (await texts(page)).filter((t) => /^Wallet/.test(t));

async function gameOverWith1000(page) {
  await page.evaluate(() => window.__arena.control.addCoins(1000));
  await page.evaluate((d) => window.__arena.control.startScene('MainMenuScene', d), GAMEOVER);
  await inScene(page, 'MainMenuScene');
  await page.waitForTimeout(800);
}
async function openStore(page) {
  await page.keyboard.press('s');
  await inScene(page, 'StoreScene');
  await page.waitForTimeout(500);
}
async function backToMenu(page) {
  await page.keyboard.press('b');
  await inScene(page, 'MainMenuScene');
  await page.waitForTimeout(800);
}

test('game over shows the stored wallet and re-entering does not change it', async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await boot(browser, baseURL);
  await gameOverWith1000(page);
  expect(await walletLine(page)).toEqual(['Wallet: 1000']);
  expect(await storedWallet(page)).toBe(1000);
  await openStore(page);
  await backToMenu(page);
  expect(await walletLine(page)).toEqual(['Wallet: 1000']);
  expect(await storedWallet(page)).toBe(1000);
  await context.close();
});

test('game over wallet follows a Store purchase', async ({ browser, baseURL }) => {
  const { context, page } = await boot(browser, baseURL);
  await gameOverWith1000(page);
  await openStore(page);
  // Buy the first affordable entry on the selected tab, whatever it costs.
  let bought = false;
  for (let i = 0; i < 12 && !bought; i++) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    await page.keyboard.press('y');
    await page.waitForTimeout(250);
    bought = (await storedWallet(page)) < 1000;
    if (!bought) await page.keyboard.press('ArrowDown');
  }
  const stored = await storedWallet(page);
  expect(stored).toBeLessThan(1000);
  await backToMenu(page);
  expect(await walletLine(page)).toEqual([`Wallet: ${stored}`]);
  expect(await storedWallet(page)).toBe(stored);
  await context.close();
});

test('game over wallet follows a Store reset', async ({ browser, baseURL }) => {
  const { context, page } = await boot(browser, baseURL);
  await gameOverWith1000(page);
  await openStore(page);
  await page.keyboard.press('r');
  await page.waitForTimeout(200);
  await page.keyboard.press('y');
  await page.waitForTimeout(300);
  await backToMenu(page);
  expect(await walletLine(page)).toEqual(['Wallet: 0']);
  expect(await storedWallet(page)).toBe(0);
  await context.close();
});
