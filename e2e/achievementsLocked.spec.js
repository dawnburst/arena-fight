import { findLayoutIssues } from '../scripts/play/lib/issues.mjs';
import { E2E_QUERY, expect, test, waitForHook } from './fixtures.js';

// AF-0216: locked badges are readable, and the game-over reveal still turns them
// from locked into full colour.
const layoutOf = (page) => page.evaluate(() => window.__arena.textLayout());

async function open(page, scene, data) {
  await page.goto(`${E2E_QUERY}&seed=7`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await waitForHook(page);
  await page.evaluate(([k, d]) => window.__arena.control.startScene(k, d), [scene, data]);
}

// The grid of AchievementsScene: 4 columns of 180x122 cards from y=110.
const CARD_W = 168;
const cardBottom = (y) => 110 + Math.floor((y - 110) / 122) * 122 + 118;

for (const [device, options] of [
  ['desktop', { viewport: { width: 800, height: 600 } }],
  ['touch 480x320', { viewport: { width: 480, height: 320 }, isMobile: true, hasTouch: true }],
]) {
  test(`${device}: locked labels are light, 13px and inside their cards`, async ({ browser }) => {
    const context = await browser.newContext({
      ...options,
      baseURL: test.info().project.use.baseURL,
    });
    const page = await context.newPage();
    await open(page, 'AchievementsScene');
    // Badges per tab; each tab also has four or eight tier labels.
    for (const [tab, [count, tiers]] of [
      [9, 8],
      [4, 4],
      [6, 4],
      [5, 4],
    ].entries()) {
      await page.evaluate(
        (categoryIndex) =>
          window.__arena.control.startScene('AchievementsScene', {
            resumeUi: { categoryIndex, selectedIndex: 0 },
          }),
        tab,
      );
      await expect.poll(async () => (await layoutOf(page)).badges.length).toBe(count);
      const layout = await layoutOf(page);
      const labels = layout.texts.filter((t) => t.y >= 110 && t.y < 480 && t.text !== '🔒');
      expect(layout.texts.filter((t) => t.text === '🔒')).toHaveLength(count);
      expect(labels).toHaveLength(count + tiers);
      for (const t of labels) {
        expect(t.color, t.text).toBe('#bbbbbb');
        expect(t.fs, t.text).toBe('13px');
        expect(t.w, t.text).toBeLessThanOrEqual(CARD_W);
        expect(t.y + t.h, t.text).toBeLessThanOrEqual(cardBottom(t.y));
      }
      expect(findLayoutIssues(layout, `tab ${tab}`)).toEqual([]);
    }
    await context.close();
  });
}

test('the game-over reveal starts locked and ends at full colour', async ({ page }) => {
  const ids = ['slayer', 'boss-hunter', 'wave-climber', 'combo', 'treasure'].flatMap((id) => [
    `${id}-1`,
    `${id}-2`,
  ]);
  await open(page, 'MainMenuScene', {
    gameOver: true,
    score: 100,
    wave: 11,
    summary: {},
    newAchievements: ids,
  });
  // The last badge starts to pop in 1.8 s after the first, so it is still locked here.
  // Read it in the same call that sees it, so a slow machine cannot miss the state.
  const last = await page.waitForFunction((n) => {
    const { badges } = window.__arena.textLayout();
    return badges.length === n && badges.at(-1);
  }, ids.length);
  expect(await last.jsonValue()).toMatchObject({ alpha: 0.7, tint: 0x808080 });
  await expect
    .poll(async () => (await layoutOf(page)).badges.map((b) => `${b.alpha}:${b.tint}`), {
      timeout: 20_000,
    })
    .toEqual(ids.map(() => `1:${0xffffff}`));
});
