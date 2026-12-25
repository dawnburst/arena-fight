import { E2E_QUERY, expect, pressKey, test } from './fixtures.js';

// AF-0217: Store and Achievements tabs have a hit zone of at least 140 x 36
// canvas units, so a tap beside or below the label still switches tab.
const VIEWPORTS = {
  desktop: { viewport: { width: 800, height: 600 } },
  mobile: { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true },
  // 600 logical units wide: the narrowest canvas, where BACK reaches the tabs.
  narrow: { viewport: { width: 390, height: 390 }, isMobile: true, hasTouch: true },
};

const SCENES = {
  StoreScene: {
    tabs: ['WEAPONS', 'EQUIPMENT', 'SKINS'],
    // Top of the first list row.
    contentTop: 91,
  },
  AchievementsScene: {
    tabs: ['Combat', 'Progression', 'Mastery', 'Collection'],
    // Top of the badge grid.
    contentTop: 110,
  },
};

async function boot(browser, baseURL, name, wallet = 0) {
  const context = await browser.newContext(VIEWPORTS[name]);
  const page = await context.newPage();
  await page.goto(`${baseURL}${E2E_QUERY}&seed=7`);
  await page.evaluate((w) => {
    localStorage.clear();
    localStorage.setItem('arenaFight.save.v1', JSON.stringify({ version: 6, wallet: w }));
  }, wallet);
  await page.reload();
  await page.waitForFunction(() => window.__arena?.activeSceneKeys?.length > 0, null, {
    timeout: 30_000,
  });
  return { context, page };
}

async function open(page, scene) {
  await page.evaluate((s) => window.__arena.control.startScene(s, {}), scene);
  await page.waitForFunction((s) => window.__arena.activeSceneKeys.includes(s), scene);
  await page.waitForTimeout(600);
}

const layout = (page) => page.evaluate(() => window.__arena.textLayout());
const findText = async (page, name) =>
  (await layout(page)).texts.find((t) => t.text.replace(/^\[ | \]$/g, '').trim() === name);
const activeTab = async (page, scene) =>
  (await layout(page)).texts
    .map((t) => t.text.replace(/^\[ (.*) \]$/, '$1|').trim())
    .filter((t) => t.endsWith('|') && SCENES[scene].tabs.includes(t.slice(0, -1)))
    .map((t) => t.slice(0, -1));

// Taps (or clicks) the canvas at logical game coordinates.
async function tap(page, name, x, y) {
  const { rect, game } = await page.evaluate(() => {
    const r = document.querySelector('#game canvas').getBoundingClientRect();
    return {
      rect: { x: r.x, y: r.y, w: r.width, h: r.height },
      game: window.__arena.viewportInfo().game,
    };
  });
  const px = rect.x + (x * rect.w) / game.width;
  const py = rect.y + (y * rect.h) / game.height;
  if (VIEWPORTS[name].hasTouch) await page.touchscreen.tap(px, py);
  else await page.mouse.click(px, py);
  await page.waitForTimeout(200);
}

for (const name of ['desktop', 'mobile']) {
  for (const [scene, { tabs, contentTop }] of Object.entries(SCENES)) {
    test(`${scene} ${name}: a tap below or beside a tab label switches tab`, async ({
      browser,
      baseURL,
    }) => {
      const { context, page } = await boot(browser, baseURL, name);
      await open(page, scene);
      const second = await findText(page, tabs[1]);
      await tap(page, name, second.x + second.w / 2, second.y + second.h + 6);
      expect(await activeTab(page, scene)).toEqual([tabs[1]]);
      const third = await findText(page, tabs[2]);
      await tap(page, name, third.x + third.w + 10, third.y + third.h / 2);
      expect(await activeTab(page, scene)).toEqual([tabs[2]]);
      // Only the active tab has the accent colour and an underline.
      (await layout(page)).tabs.forEach((z, i) => {
        expect(z.color).toBe(i === 2 ? '#ffd54f' : '#bbbbbb');
        if (i === 2) expect(z.underlineW).toBeGreaterThan(40);
        else expect(z.underlineW).toBe(0);
      });
      await context.close();
    });

    test(`${scene} ${name}: tab zones are 140x36, clear of neighbours, live to the edge`, async ({
      browser,
      baseURL,
    }) => {
      const { context, page } = await boot(browser, baseURL, name);
      await open(page, scene);
      const first = await layout(page);
      const zones = first.tabs;
      expect(zones).toHaveLength(tabs.length);
      zones.forEach((z, i) => {
        expect(z.w).toBeGreaterThanOrEqual(140);
        expect(z.h).toBeGreaterThanOrEqual(36);
        expect(z.y + z.h).toBeLessThanOrEqual(contentTop);
        for (const other of [...zones.slice(i + 1), ...first.buttons]) {
          const apart =
            z.x + z.w <= other.x ||
            other.x + other.w <= z.x ||
            z.y + z.h <= other.y ||
            other.y + other.h <= z.y;
          expect(apart, `${JSON.stringify(z)} overlaps ${JSON.stringify(other)}`).toBe(true);
        }
      });
      // Every corner of every zone switches to its tab, coming from another one.
      for (let i = 0; i < tabs.length; i++) {
        const z = zones[i];
        for (const [x, y] of [
          [z.x + 2, z.y + 2],
          [z.x + z.w - 2, z.y + 2],
          [z.x + 2, z.y + z.h - 2],
          [z.x + z.w - 2, z.y + z.h - 2],
        ]) {
          await pressKey(page, scene === 'StoreScene' ? 'ArrowRight' : 'Tab');
          if ((await activeTab(page, scene))[0] === tabs[i]) {
            await pressKey(page, scene === 'StoreScene' ? 'ArrowRight' : 'Tab');
          }
          await tap(page, name, x, y);
          expect(await activeTab(page, scene)).toEqual([tabs[i]]);
        }
      }
      await context.close();
    });
  }

  test(`StoreScene ${name}: tabs are inert under the reset prompt`, async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await boot(browser, baseURL, name);
    await open(page, 'StoreScene');
    const skins = await findText(page, 'SKINS');
    await pressKey(page, 'r');
    await tap(page, name, skins.x + skins.w / 2, skins.y + skins.h + 6);
    await pressKey(page, 'n');
    await page.waitForTimeout(200);
    expect(await activeTab(page, 'StoreScene')).toEqual(['WEAPONS']);
    await context.close();
  });

  test(`AchievementsScene ${name}: a tap on a tab under the popup only closes it`, async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await boot(browser, baseURL, name);
    await open(page, 'AchievementsScene');
    const mastery = await findText(page, 'Mastery');
    await pressKey(page, 'Enter');
    await page.waitForTimeout(200);
    await tap(page, name, mastery.x + mastery.w / 2, mastery.y + mastery.h + 6);
    expect((await layout(page)).texts.map((t) => t.text)).not.toContain('tap / B to close');
    expect(await activeTab(page, 'AchievementsScene')).toEqual(['Combat']);
    await context.close();
  });
}

test('StoreScene mobile: tabs are inert under the buy confirm', async ({ browser, baseURL }) => {
  const { context, page } = await boot(browser, baseURL, 'mobile', 100_000);
  await open(page, 'StoreScene');
  const skins = await findText(page, 'SKINS');
  const row = await findText(page, 'Shotgun');
  await tap(page, 'mobile', row.x + 4, row.y + row.h / 2);
  expect((await layout(page)).texts.some((t) => t.text.startsWith('Buy '))).toBe(true);
  await tap(page, 'mobile', skins.x + skins.w / 2, skins.y + skins.h + 6);
  expect(await activeTab(page, 'StoreScene')).toEqual(['WEAPONS']);
  await context.close();
});

test('narrow canvas: BACK wins where it reaches a tab zone', async ({ browser, baseURL }) => {
  const { context, page } = await boot(browser, baseURL, 'narrow');
  for (const scene of Object.keys(SCENES)) {
    await open(page, scene);
    const { buttons, tabs } = await layout(page);
    const back = buttons[0];
    const x = back.x + 10;
    const y = back.y + back.h / 2;
    const under = tabs.some((z) => x > z.x && x < z.x + z.w && y > z.y && y < z.y + z.h);
    expect(under, 'the tap point is inside a tab zone too').toBe(true);
    await tap(page, 'narrow', x, y);
    await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('MainMenuScene'));
  }
  await context.close();
});
