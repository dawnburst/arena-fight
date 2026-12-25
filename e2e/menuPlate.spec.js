import { findLayoutIssues } from '../scripts/play/lib/issues.mjs';
import { E2E_QUERY, expect, test, waitForHook, waitSteps } from './fixtures.js';

// AF-0215: game-over and BEST text is larger on touch and sits on a dark plate
// sized from its content, left of the menu selection caret.
const DESKTOP = { viewport: { width: 800, height: 600 } };
const MOBILE = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };

const TIERS = ['wave-climber', 'slayer', 'treasure', 'boss-hunter', 'combo'];
const BADGE_IDS = [
  ...TIERS.flatMap((id) => [1, 2, 3, 4].map((n) => `${id}-${n}`)),
  'first-blood',
  'sharpshooter',
  'untouchable',
  'arsenal',
];
const KILL_TYPES = [
  'swarmer',
  'tank',
  'firecaster',
  'splitter',
  'splitter-child',
  'bomber',
  'egg',
  'slime',
  'healer',
  'summoner',
  'dasher',
  'shielded',
  'teleporter',
  'sniper',
];

const gameOver = ({ kills = [], badges = [] } = {}) => ({
  gameOver: true,
  score: 1234567,
  wave: 100,
  coinsEarned: 98765,
  cause: 'projectile:teleporter',
  summary: {
    kills: kills.length * 250,
    bosses: 9,
    durationMs: 3_599_000,
    longestCombo: 120,
    shotsFired: 100,
    shotsHit: 57,
    killsByType: Object.fromEntries(kills.map((k) => [k, 250])),
  },
  newAchievements: badges,
});

const RECORDS = {
  achievements: BADGE_IDS,
  stats: { bestWave: 100, bestScore: 1234567, bossesDefeated: 150 },
  wallet: 1234567,
};

const STATES = [
  { name: 'no kills, no badges', save: {}, data: gameOver(), badges: 0 },
  {
    name: 'checkpoint, many kill types, 2 badges',
    save: { ...RECORDS, progress: { checkpointWave: 90 } },
    data: gameOver({ kills: KILL_TYPES, badges: BADGE_IDS.slice(0, 2) }),
    badges: 2,
  },
  {
    name: 'checkpoint, many kill types, 9 badges',
    save: { ...RECORDS, progress: { checkpointWave: 90 } },
    data: gameOver({ kills: KILL_TYPES, badges: BADGE_IDS.slice(0, 9) }),
    badges: 9,
  },
  {
    name: 'checkpoint, many kill types, every badge',
    save: { ...RECORDS, progress: { checkpointWave: 90 } },
    data: gameOver({ kills: KILL_TYPES, badges: BADGE_IDS }),
    badges: BADGE_IDS.length,
  },
  {
    name: 'long unlock headline',
    save: {},
    data: gameOver({ kills: ['swarmer'], badges: ['treasure-4'] }),
    badges: 1,
  },
  { name: 'BEST without a rarest badge', save: {}, badges: 0 },
  {
    name: 'BEST with a rarest badge and a checkpoint',
    save: { ...RECORDS, progress: { checkpointWave: 90 } },
    badges: 1,
  },
];

async function open(browser, baseURL, options, state) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await page.goto(`${baseURL}${E2E_QUERY}&seed=7`);
  await page.evaluate((save) => {
    localStorage.clear();
    localStorage.setItem('arenaFight.save.v1', JSON.stringify({ version: 6, ...save }));
  }, state.save);
  await page.reload();
  await waitForHook(page);
  await page.evaluate(
    (data) => window.__arena.control.startScene('MainMenuScene', data),
    state.data,
  );
  await page.waitForFunction(
    () =>
      window.__arena
        .textLayout()
        .texts.some((t) => t.scene === 'MainMenuScene' && t.text.startsWith('Arena:')),
    null,
    { timeout: 20_000 },
  );
  await waitForBadges(page, state.badges);
  return { context, page, layout: await page.evaluate(() => window.__arena.textLayout()) };
}

// Waits until every badge has finished its pop-in: all are full size and none
// changed over the last few game steps (16 px is the smallest badge).
async function waitForBadges(page, count) {
  let last = null;
  await expect
    .poll(
      async () => {
        await waitSteps(page, 3);
        const { badges } = await page.evaluate(() => window.__arena.textLayout());
        const now = JSON.stringify(badges);
        const settled = now === last && badges.length === count && badges.every((b) => b.w >= 15.5);
        last = now;
        return settled;
      },
      { timeout: 20_000, intervals: [50] },
    )
    .toBe(true);
}

const inside = (box, plate) =>
  box.x >= plate.x - 1 &&
  box.y >= plate.y - 1 &&
  box.x + box.w <= plate.x + plate.w + 1 &&
  box.y + box.h <= plate.y + plate.h + 1;

function expectPlatedLayout(layout, name) {
  // The menu button column is right-anchored; everything left of it, bar the
  // title, is the summary column.
  const buttonX = layout.width - 280;
  const column = layout.texts.filter((t) => t.x < buttonX && t.text !== 'ARENA FIGHT');
  const plates = layout.plates.filter((p) => p.scene === 'MainMenuScene');
  expect(plates.length).toBeGreaterThan(0);
  for (const item of [...column, ...layout.badges]) {
    expect(
      plates.some((p) => inside(item, p)),
      `${item.text ?? 'badge'} ${JSON.stringify(item)} on a plate ${JSON.stringify(plates)}`,
    ).toBe(true);
  }
  for (const p of plates) {
    // The selection caret starts 16.5 px left of the buttons.
    expect(p.x + p.w).toBeLessThan(buttonX - 16.5);
    expect(p.y + p.h).toBeLessThanOrEqual(layout.height);
    expect(p.depth).toBeLessThan(0);
  }
  const sorted = [...plates].sort((a, b) => a.y - b.y);
  for (let i = 1; i < sorted.length; i++) {
    expect(sorted[i].y).toBeGreaterThanOrEqual(sorted[i - 1].y + sorted[i - 1].h);
  }
  for (const b of layout.badges) {
    for (const t of column) {
      const w = Math.min(b.x + b.w, t.x + t.w) - Math.max(b.x, t.x);
      const h = Math.min(b.y + b.h, t.y + t.h) - Math.max(b.y, t.y);
      expect(w > 1 && h > 1, `badge over "${t.text}"`).toBe(false);
    }
  }
  expect(findLayoutIssues(layout, name)).toEqual([]);
}

for (const [device, options] of [
  ['desktop', DESKTOP],
  ['touch', MOBILE],
]) {
  for (const state of STATES) {
    test(`${device}: plate holds the content (${state.name})`, async ({ browser, baseURL }) => {
      const { context, layout } = await open(browser, baseURL, options, state);
      expectPlatedLayout(layout, state.name);
      await context.close();
    });
  }
}

// [text prefix, desktop px]: every summary text of 16 px or less.
const GAME_OVER_FONTS = [
  ['Killed by', 16],
  ["You'll continue", 13],
  ['Wave reached', 15],
  ['Enemies slain', 15],
  ['Kills by type', 13],
  ['Swarmer 250', 12],
  ['🏆', 15],
  ['+', 12],
  ['Achievements: ', 14],
  ['Wallet', 14],
  ['Arena:', 14],
];
const BEST_FONTS = [
  ['Checkpoint', 14],
  ['Best Wave', 16],
  ['Level ', 14],
  ['Rarest unlock', 13],
  ['Wave Climber', 14],
  ['+', 12],
  ['Arena:', 14],
];

for (const [device, options, scale] of [
  ['desktop', DESKTOP, 1],
  ['touch', MOBILE, 1.3],
]) {
  test(`${device}: summary font sizes`, async ({ browser, baseURL }) => {
    for (const [state, fonts] of [
      [STATES[1], GAME_OVER_FONTS],
      [STATES[6], BEST_FONTS],
    ]) {
      const { context, layout } = await open(browser, baseURL, options, state);
      for (const [prefix, base] of fonts) {
        const hit = layout.texts.find((t) => t.text.startsWith(prefix));
        expect(hit, prefix).toBeTruthy();
        expect(Number.parseFloat(hit.fs), prefix).toBe(Math.round(base * scale));
      }
      await context.close();
    }
  });
}

// Narrow touch canvases (logical width 800 and 720) fall back to the desktop
// layout and font sizes; 480x320 (900) is the smallest phone and keeps the
// larger text. Busiest states only.
const CHECKPOINT = { ...RECORDS, progress: { checkpointWave: 100 } };
const BUSY_STATES = [
  {
    name: 'every badge',
    save: CHECKPOINT,
    data: gameOver({ kills: KILL_TYPES, badges: BADGE_IDS }),
    badges: BADGE_IDS.length,
  },
  {
    name: 'long unlock headline',
    save: CHECKPOINT,
    data: gameOver({ kills: KILL_TYPES, badges: ['treasure-4'] }),
    badges: 1,
  },
  { name: 'BEST with a checkpoint', save: CHECKPOINT, badges: 1 },
];

for (const [width, height, scale] of [
  [600, 450, 1],
  [540, 450, 1],
  [480, 320, 1.3],
]) {
  const options = { viewport: { width, height }, isMobile: true, hasTouch: true };
  for (const state of BUSY_STATES) {
    test(`touch ${width}x${height}: plate holds the content (${state.name})`, async ({
      browser,
      baseURL,
    }) => {
      const { context, layout } = await open(browser, baseURL, options, state);
      expectPlatedLayout(layout, state.name);
      const [prefix, base] = state.data ? ['Wave reached', 15] : ['Best Wave', 16];
      const hit = layout.texts.find((t) => t.text.startsWith(prefix));
      expect(Number.parseFloat(hit.fs)).toBe(Math.round(base * scale));
      await context.close();
    });
  }
}
