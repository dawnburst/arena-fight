import { E2E_QUERY, expect, pressKey, test, waitSteps } from './fixtures.js';

// AF-0371: the Store's practice room (TRY). Nothing from it may reach the save, it
// holds every weapon, dummies die and come back, and BACK returns to the Store on
// the same tab and row. Reached by keyboard (T), mouse click and touch tap.

const SAVE_KEY = 'arenaFight.save.v1';
const DESKTOP = { viewport: { width: 800, height: 600 } };
const MOBILE = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };

async function boot(browser, baseURL, opts, { coins = 500, save = null } = {}) {
  const context = await browser.newContext(opts);
  const page = await context.newPage();
  await page.goto(`${baseURL}${E2E_QUERY}&seed=7`);
  await page.evaluate(
    ([k, v]) => {
      localStorage.clear();
      if (v) localStorage.setItem(k, JSON.stringify(v));
    },
    [SAVE_KEY, save],
  );
  await page.reload();
  await page.waitForFunction(() => window.__arena?.activeSceneKeys?.length > 0, null, {
    timeout: 30_000,
  });
  // A save with coins, so a leak (a coin, a stat) would show.
  if (coins) await page.evaluate((n) => window.__arena.control.addCoins(n), coins);
  await page.evaluate(() => window.__arena.control.startScene('StoreScene', {}));
  await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('StoreScene'));
  await page.waitForTimeout(600);
  return { context, page };
}

const rawSave = (page) => page.evaluate((k) => localStorage.getItem(k), SAVE_KEY);
const memSave = (page) => page.evaluate(() => JSON.stringify(window.__arena.save));
const texts = async (page) => (await page.evaluate(() => window.__arena.textLayout())).texts;
const practice = (page) => page.evaluate(() => window.__arena.state?.practice ?? null);

async function mapper(page) {
  const r = await page.evaluate(() => {
    const b = document.querySelector('#game canvas').getBoundingClientRect();
    return { x: b.x, y: b.y, h: b.height };
  });
  const k = r.h / 600;
  return (lx, ly) => ({ x: r.x + lx * k, y: r.y + ly * k });
}

// The centre of the row's [TRY] button, in page CSS px.
async function tryPoint(page, row) {
  const tries = (await texts(page))
    .filter((t) => t.scene === 'StoreScene' && t.text === '[TRY]')
    .sort((a, b) => a.y - b.y);
  expect(tries.length).toBeGreaterThan(row);
  const t = tries[row];
  return (await mapper(page))(t.x + t.w / 2, t.y + t.h / 2);
}

async function enterRoom(page) {
  await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('GameScene'));
  await page.waitForFunction(() => window.__arena.state?.practice?.slots === 6, null, {
    timeout: 30_000,
  });
}

// Shoots the nearest still dummy (a corner one) until the room counts a kill.
async function killADummy(page) {
  const before = (await practice(page)).kills;
  await page.evaluate(() => {
    const s = window.__arena.state;
    const d = s.enemies
      .filter((e) => Math.abs(e.vx) < 1 && (e.x < 200 || e.x > 600))
      .sort(
        (a, b) =>
          Math.hypot(a.x - s.player.x, a.y - s.player.y) -
          Math.hypot(b.x - s.player.x, b.y - s.player.y),
      )[0];
    window.__arena.control.input({
      fire: true,
      aim: Math.atan2(d.y - s.player.y, d.x - s.player.x),
    });
  });
  await page.waitForFunction((n) => window.__arena.state.practice.kills > n, before, {
    timeout: 20_000,
  });
  await page.evaluate(() => window.__arena.control.input(null));
}

test.describe('practice room (AF-0371)', () => {
  test('keyboard: T enters, every weapon, kills, Esc returns, save unchanged', async ({
    browser,
    baseURL,
    errors,
  }) => {
    const { context, page } = await boot(browser, baseURL, DESKTOP);
    const rawBefore = await rawSave(page);
    const memBefore = await memSave(page);
    expect(rawBefore).toContain('"wallet":500');

    // Store -> third weapon row, then T.
    await pressKey(page, 'ArrowDown');
    await pressKey(page, 'ArrowDown');
    await pressKey(page, 't');
    await enterRoom(page);
    let room = await practice(page);
    expect(room.weapons).toBe(10);
    expect(room.weapon).toBe('shotgun'); // Common tier: pistol, burst; uncommon: shotgun
    expect(room.dummies).toBe(6);

    // Weapon keys: digit picks, C is next, X is back.
    await pressKey(page, '6');
    expect((await practice(page)).weapon).toBe('sniper');
    await pressKey(page, 'c');
    expect((await practice(page)).weapon).toBe('boomerang');
    await pressKey(page, 'x');
    expect((await practice(page)).weapon).toBe('sniper');
    await pressKey(page, '1');
    expect((await practice(page)).weapon).toBe('pistol');

    // Kill a dummy; it comes back; no coin or score appears.
    await killADummy(page);
    room = await practice(page);
    expect(room.kills).toBeGreaterThanOrEqual(1);
    await page.waitForFunction(() => window.__arena.state.practice.dummies === 6, null, {
      timeout: 20_000,
    });
    const state = await page.evaluate(() => window.__arena.state);
    expect(state.coinsThisRun).toBe(0);
    expect(state.combo).toBe(1);
    expect(state.shotsFired).toBe(0);

    // Esc: back in the Store, same tab and row (the row's description shows).
    await pressKey(page, 'Escape');
    await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('StoreScene'));
    await waitSteps(page, 4);
    expect((await texts(page)).some((t) => t.text.startsWith('6-pellet burst'))).toBe(true);

    expect(await rawSave(page)).toBe(rawBefore);
    expect(await memSave(page)).toBe(memBefore);
    expect(errors.messages).toEqual([]);
    await context.close();
  });

  test('mouse: clicking TRY enters without buying, BACK leaves, save unchanged', async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await boot(browser, baseURL, DESKTOP);
    const rawBefore = await rawSave(page);
    const memBefore = await memSave(page);
    const p = await tryPoint(page, 1); // Burst: unowned, 700 coins, cannot be bought
    await page.mouse.click(p.x, p.y);
    await enterRoom(page);
    expect((await practice(page)).weapon).toBe('burst');
    await killADummy(page);
    // Leaving by the keyboard (Esc) after a mouse entry.
    await pressKey(page, 'Escape');
    await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('StoreScene'));
    expect(await rawSave(page)).toBe(rawBefore);
    expect(await memSave(page)).toBe(memBefore);
    await context.close();
  });

  test('TRY never buys: a weapon that can be afforded stays unowned', async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await boot(browser, baseURL, DESKTOP, { coins: 2000 });
    const rawBefore = await rawSave(page);
    const before = await page.evaluate(() => window.__arena.save);
    expect(before.wallet).toBe(2000);
    expect(before.ownedWeapons).not.toContain('burst');
    const p = await tryPoint(page, 1); // Burst: 700 coins, affordable
    await page.mouse.click(p.x, p.y);
    await enterRoom(page);
    expect((await practice(page)).weapon).toBe('burst');
    await pressKey(page, 'Escape');
    await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('StoreScene'));
    await waitSteps(page, 4);
    const after = await page.evaluate(() => window.__arena.save);
    expect(after.wallet).toBe(2000);
    expect(after.ownedWeapons).toEqual(before.ownedWeapons);
    expect(after.loadout).toEqual(before.loadout);
    expect(await rawSave(page)).toBe(rawBefore);
    await context.close();
  });

  for (const [name, opts] of [
    ['desktop', DESKTOP],
    ['mobile', MOBILE],
  ]) {
    test(`[TRY] clears the widest badge and price on every row (${name})`, async ({
      browser,
      baseURL,
    }) => {
      // Wave 25 reached and an empty wallet: legendary rows read [NEED 2xxxx].
      const { context, page } = await boot(browser, baseURL, opts, {
        coins: 0,
        save: { version: 6, stats: { bestWave: 30 } },
      });
      const all = (await texts(page)).filter((t) => t.scene === 'StoreScene');
      const tries = all.filter((t) => t.text === '[TRY]');
      expect(tries.length).toBe(10);
      const badges = all.filter((t) => /^\[(NEED|OWNED|BUY|WAVE)/.test(t.text));
      expect(badges.some((t) => /NEED ¢20000/.test(t.text))).toBe(true);
      const hit = (a, b) =>
        a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      for (const t of tries) {
        for (const o of [...badges, ...all.filter((x) => /^¢ \d+$/.test(x.text))]) {
          expect(hit(t, o), `[TRY] at y${t.y} vs "${o.text}"`).toBe(false);
        }
        expect(t.x + t.w).toBeLessThanOrEqual(opts.viewport.width > 800 ? 10_000 : 800);
      }
      // A gap of at least 10 px to the row's badge.
      for (const t of tries) {
        const b = badges.find((o) => Math.abs(o.y - t.y) < 12);
        expect(t.x - (b.x + b.w)).toBeGreaterThanOrEqual(9);
      }
      await context.close();
    });
  }

  test('touch: tapping TRY enters, the EXIT button leaves, save unchanged', async ({
    browser,
    baseURL,
    errors,
  }) => {
    const { context, page } = await boot(browser, baseURL, MOBILE);
    const rawBefore = await rawSave(page);
    const memBefore = await memSave(page);
    const p = await tryPoint(page, 0);
    await page.touchscreen.tap(p.x, p.y);
    await enterRoom(page);
    expect((await practice(page)).weapon).toBe('pistol');

    const exit = (await texts(page)).find((t) => t.scene === 'GameScene' && t.text === 'EXIT');
    expect(exit, 'touch EXIT button').toBeTruthy();
    const at = await mapper(page);
    const q = at(exit.x + exit.w / 2, exit.y + exit.h / 2);
    await page.touchscreen.tap(q.x, q.y);
    await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('StoreScene'));
    expect(await rawSave(page)).toBe(rawBefore);
    expect(await memSave(page)).toBe(memBefore);
    expect(errors.messages).toEqual([]);
    await context.close();
  });
});
