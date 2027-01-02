import { CFG } from '../src/config.js';
import { E2E_QUERY, expect, pressKey, test, waitSteps } from './fixtures.js';

// AF-0370: the kill-charged lightning storm. The bar fills by kills (25), key E or the
// touch ZAP button releases it on the nearest enemies (deterministic, staggered by game
// steps), bosses take capped flat damage, the player is never hurt, nothing is saved, and
// the demo and the tutorial have none. Kills and reads happen in page calls.

const P = CFG.superPower;
const DESKTOP = { viewport: { width: 800, height: 600 } };
const MOBILE = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const power = (page) => page.evaluate(() => window.__arena.state.powerFx);
const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

async function boot(browser, baseURL, opts, renderer, extra = '') {
  const context = await browser.newContext(opts);
  const page = await context.newPage();
  await page.goto(`${baseURL}${E2E_QUERY}&seed=7&renderer=${renderer}${extra}`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.__arena?.activeSceneKeys?.length > 0, null, {
    timeout: 30_000,
  });
  await wait(800);
  return { context, page };
}

async function startRun(page, startWave = 1) {
  await page.evaluate((w) => window.__arena.control.startRun({ startWave: w }), startWave);
  await page.waitForFunction(() => window.__arena.state?.player, null, { timeout: 30_000 });
  await page.evaluate(() => {
    window.__arena.control.holdSpawns();
    window.__arena.control.clearEnemies();
  });
}

// Kills `n` swarmers in one step (each kill adds one to the bar).
const kills = (page, n) =>
  page.evaluate((count) => {
    const c = window.__arena.control;
    for (let i = 0; i < count; i++) c.spawnFoe('Swarmer', 40 + (i % 10) * 24, 560 - (i >> 3) * 24);
    c.hitFoes(999);
  }, n);

// Stages probe enemies around the player: [type, dx, dy] each.
const stage = (page, list) =>
  page.evaluate((items) => {
    const { x, y } = window.__arena.state.player;
    for (const [type, dx, dy] of items) window.__arena.control.spawnFoe(type, x + dx, y + dy);
  }, list);

const live = (page) =>
  page.evaluate(() => window.__arena.state.enemies.map((e) => ({ type: e.type, hp: e.hp })));

for (const renderer of ['canvas', 'webgl']) {
  test(`25 kills fill the bar, E strikes nearby enemies and empties it on ${renderer}`, async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(90_000);
    const { context, page } = await boot(browser, baseURL, DESKTOP, renderer, '&quality=high');
    await startRun(page);
    const a = await power(page);
    expect(a).toMatchObject({ on: true, kills: 0, max: 25, full: false, hint: '' });
    expect(a.bar).not.toBeNull();

    await kills(page, 24);
    expect(await power(page)).toMatchObject({ kills: 24, full: false });
    // E before it is full does nothing.
    await pressKey(page, 'e');
    expect((await power(page)).released).toBe(0);
    await kills(page, 1);
    const full = await power(page);
    expect(full).toMatchObject({ kills: 25, full: true, hint: 'READY [E]' });

    // Nothing in range: a full bar is kept.
    await pressKey(page, 'e');
    expect(await power(page)).toMatchObject({ full: true, released: 0 });

    await stage(page, [
      ['Swarmer', 60, 0],
      ['Swarmer', -80, 40],
      ['Tank', 0, -100],
      ['Bomber', 30, 30],
      ['Swarmer', P.radius + 120, 0], // out of range
    ]);
    const hpBefore = await page.evaluate(() => window.__arena.state.player.hp);
    await pressKey(page, 'e');
    const queued = await power(page);
    expect(queued.released).toBe(1);
    expect(queued).toMatchObject({ kills: 0, full: false });
    await page.waitForFunction(() => window.__arena.state.powerFx.queued === 0);
    const after = await power(page);
    // The bomber dies first and its blast takes a swarmer with it, so 3 or 4 bolts land.
    expect(after.struck).toBeGreaterThanOrEqual(3);
    expect(after.peak).toBeGreaterThan(0);
    await page.waitForFunction(() => window.__arena.state.powerFx.bolts === 0);

    // The tank survives one bolt (8 hp, 6 damage); the far swarmer is untouched; the
    // rest are dead, and the player took no damage from the bomber's blast.
    const left = await live(page);
    expect(left.filter((e) => e.type === 'tank')).toEqual([{ type: 'tank', hp: 8 - P.damage }]);
    expect(left.filter((e) => e.type === 'swarmer')).toHaveLength(1);
    expect(left.some((e) => e.type === 'bomber')).toBe(false);
    expect(await page.evaluate(() => window.__arena.state.player.hp)).toBe(hpBefore);
    // Storm kills do not refill the bar.
    expect((await power(page)).kills).toBe(0);
    await context.close();
  });
}

test('the bar is run-local: no save change, and a new run starts empty', async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await boot(browser, baseURL, DESKTOP, 'canvas');
  await startRun(page);
  const before = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  await kills(page, 25);
  await stage(page, [['Swarmer', 50, 0]]);
  await pressKey(page, 'e');
  await page.waitForFunction(() => window.__arena.state.powerFx.released === 1);
  await kills(page, 10);
  expect((await power(page)).kills).toBe(10);
  const during = await page.evaluate(() => {
    const out = { ...localStorage };
    return JSON.stringify(out);
  });
  // Only run bookkeeping may differ; no power key or field appears.
  expect(during).not.toMatch(/power|storm/i);
  expect(Object.keys(JSON.parse(before))).toEqual(Object.keys(JSON.parse(during)));
  await page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
  await page.waitForFunction(() => window.__arena.state?.powerFx?.kills === 0);
  await context.close();
});

test('pause freezes a storm in flight and E is ignored while paused', async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90_000);
  const { context, page } = await boot(browser, baseURL, DESKTOP, 'canvas', '&quality=high');
  await startRun(page);
  await page.evaluate(() => window.__arena.control.fillPower());
  await stage(page, [
    ['Tank', 40, 0],
    ['Tank', 80, 0],
    ['Tank', 120, 0],
    ['Tank', -40, 0],
    ['Tank', -80, 0],
    ['Tank', -120, 0],
    ['Tank', 0, 60],
    ['Tank', 0, -60],
  ]);
  await page.evaluate(() => window.__arena.control.releasePower());
  await pressKey(page, 'p');
  expect(await page.evaluate(() => window.__arena.state.paused)).toBe(true);
  const frozen = await power(page);
  expect(frozen.queued).toBeGreaterThan(0);
  await waitSteps(page, 20);
  expect(await power(page)).toMatchObject({ queued: frozen.queued, struck: frozen.struck });
  await pressKey(page, 'p');
  await page.waitForFunction(() => window.__arena.state.powerFx.queued === 0);
  expect((await power(page)).struck).toBe(8);

  // A full bar and a key pressed while paused: no release.
  await page.evaluate(() => window.__arena.control.fillPower());
  await pressKey(page, 'p');
  await pressKey(page, 'e');
  await pressKey(page, 'p');
  await waitSteps(page, 4);
  expect(await power(page)).toMatchObject({ released: 1, full: true });
  await context.close();
});

test('a boss takes capped, flat damage (no weak-point multiplier)', async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const { context, page } = await boot(browser, baseURL, DESKTOP, 'canvas', '&quality=high');
  await page.evaluate(() => window.__arena.control.startRun({ startWave: 10 }));
  await page.waitForFunction(() => window.__arena.state?.boss, null, { timeout: 60_000 });
  // Put the player right under the boss, in range.
  await page.evaluate(() => {
    const b = window.__arena.state.boss;
    window.__arena.control.placePlayer(b.x, b.y + 120);
    window.__arena.control.fillPower();
  });
  const total = (b) => b.hp + b.shield;
  const b0 = await page.evaluate(() => window.__arena.state.boss);
  await page.evaluate(() => window.__arena.control.releasePower());
  await page.waitForFunction(() => window.__arena.state.powerFx.queued === 0);
  const b1 = await page.evaluate(() => window.__arena.state.boss);
  const dealt = total(b0) - total(b1);
  expect(dealt).toBeGreaterThan(0);
  expect(dealt).toBeLessThanOrEqual(P.boss.damage * P.boss.maxBolts);
  expect((await power(page)).struck).toBeLessThanOrEqual(P.boss.maxBolts + P.maxTargets);
  await context.close();
});

test('Low quality draws fewer bolts; reduce effects keeps the same damage', async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const results = {};
  for (const [label, extra] of [
    ['high', '&quality=high&reduceEffects=0'],
    ['low', '&quality=low&reduceEffects=0'],
    ['reduced', '&quality=high&reduceEffects=1'],
  ]) {
    const { context, page } = await boot(browser, baseURL, DESKTOP, 'canvas', extra);
    await startRun(page);
    await page.evaluate(() => window.__arena.control.fillPower());
    const items = [];
    for (let i = 0; i < 8; i++) items.push(['Tank', (i - 4) * 24, 50]);
    await stage(page, items);
    await page.evaluate(() => window.__arena.control.releasePower());
    await page.waitForFunction(() => window.__arena.state.powerFx.queued === 0);
    const end = await power(page);
    await page.waitForFunction(() => window.__arena.state.powerFx.bolts === 0);
    results[label] = { peak: end.peak, struck: end.struck, left: await live(page) };
    await context.close();
  }
  expect(results.low.peak).toBeLessThanOrEqual(CFG.superPower.low.maxBolts);
  expect(results.high.peak).toBeGreaterThan(results.low.peak);
  // Gameplay is identical in all three.
  expect(results.low.struck).toBe(results.high.struck);
  expect(results.reduced.struck).toBe(results.high.struck);
  expect(results.low.left).toEqual(results.high.left);
  expect(results.reduced.left).toEqual(results.high.left);
});

test('the demo and the tutorial have no power bar', async ({ browser, baseURL }) => {
  const { context, page } = await boot(browser, baseURL, DESKTOP, 'canvas');
  await page.evaluate(() =>
    window.__arena.control.startScene('GameScene', {
      demo: true,
      demoEnemyId: 'swarmer',
      returnScene: 'MonstersScene',
      returnData: {},
    }),
  );
  await page.waitForFunction(() => window.__arena.state?.powerFx, null, { timeout: 30_000 });
  await wait(600);
  expect(await power(page)).toMatchObject({ on: false, bar: null, button: null });
  expect(await page.evaluate(() => window.__arena.control.fillPower())).toBe(false);
  await pressKey(page, 'e');
  expect((await power(page)).released).toBe(0);

  await page.evaluate(() => window.__arena.control.startScene('GameScene', { tutorial: true }));
  await page.waitForFunction(() => window.__arena.state?.powerFx?.on === false, null, {
    timeout: 30_000,
  });
  expect(await power(page)).toMatchObject({ on: false, bar: null });
  await context.close();
});

test('the bar and the ZAP button stay clear of the HUD and the controls on a phone', async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90_000);
  const { context, page } = await boot(browser, baseURL, MOBILE, 'canvas', '&quality=high');
  await startRun(page);
  const a = await power(page);
  expect(a.button).not.toBeNull();
  expect(a.button.ready).toBe(false);
  expect(a.hint).toBe('');
  const layout = await page.evaluate(() => {
    const s = window.__arena.state;
    return {
      avoid: s.killMessage.avoid,
      bar: s.powerFx.bar,
      button: s.powerFx.button,
      arena: s.arena,
    };
  });
  const box = (c) => ({ x: c.x - c.r, y: c.y - c.r, w: 2 * c.r, h: 2 * c.r });
  const zap = box(layout.button);
  expect(zap.x).toBeGreaterThanOrEqual(0);
  expect(zap.y).toBeGreaterThanOrEqual(0);
  expect(zap.y + zap.h).toBeLessThanOrEqual(layout.arena.h);
  for (const name of ['touchLeft', 'touchRight', 'touchdash', 'touchswitch', 'touchpause']) {
    const o = layout.avoid[name];
    if (o) expect(hit(zap, o), `ZAP vs ${name}`).toBe(false);
  }
  for (const name of ['combo', 'wave', 'score', 'coins', 'left', 'waveBar']) {
    const o = layout.avoid[name];
    if (o) {
      expect(hit(zap, o), `ZAP vs ${name}`).toBe(false);
      expect(hit(layout.bar, o), `bar vs ${name}`).toBe(false);
    }
  }
  for (const name of ['touchLeft', 'touchRight', 'touchdash', 'touchswitch', 'touchpause']) {
    const o = layout.avoid[name];
    if (o) expect(hit(layout.bar, o), `bar vs ${name}`).toBe(false);
  }

  // Full: the button lights up and a tap on it releases the storm.
  await page.evaluate(() => window.__arena.control.fillPower());
  await stage(page, [['Swarmer', 70, 0]]);
  await waitSteps(page, 3);
  const ready = await power(page);
  expect(ready.button.ready).toBe(true);
  expect(ready.hint).toBe('READY');
  const at = await page.evaluate((btn) => {
    const rect = window.__arena.viewportInfo().rect;
    const game = window.__arena.viewportInfo().game;
    const r = document.querySelector('canvas').getBoundingClientRect();
    return {
      x: r.left + (btn.x / game.width) * rect.width,
      y: r.top + (btn.y / game.height) * rect.height,
    };
  }, ready.button);
  await page.touchscreen.tap(at.x, at.y);
  await page.waitForFunction(() => window.__arena.state.powerFx.released === 1);
  await context.close();
});
