import { findLayoutIssues } from '../scripts/play/lib/issues.mjs';
import {
  BASE_QUERY,
  E2E_QUERY,
  expect,
  pressKey,
  test,
  waitForHook,
  waitSteps,
} from './fixtures.js';

// AF-0237: the EFFECTS row in Settings (Reduce effects) and hit-stop on big kills.

const KEY = 'arenaFight.save.v1';
const TOUCH = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 800, height: 600 } };
const SHOTS = process.env.AF_SHOTS_DIR;
// Where the CONTROLS row of PR #556 will sit (x = 520, y = 38): the EFFECTS row stays clear.
const CONTROLS_SLOT = { x: 520, y: 30, w: 264, h: 34 };

const stored = (page) => page.evaluate(() => window.__arena.save.settings.reduceEffects);
const layout = (page) => page.evaluate(() => window.__arena.textLayout());
const valueText = (page) =>
  page.evaluate(() => {
    const texts = window.__arena.textLayout().texts.map((t) => t.text);
    return texts[texts.indexOf('EFFECTS') + 1];
  });

async function openSettings(page) {
  await page.evaluate(() => window.__arena.control.startScene('SettingsScene'));
  await page.waitForFunction(() =>
    window.__arena.textLayout().texts.some((t) => t.text === 'EFFECTS'),
  );
}

async function boot(browser, baseURL, options, fullscreen) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await page.addInitScript((on) => {
    Object.defineProperty(document, 'fullscreenEnabled', { value: on, configurable: true });
    Object.defineProperty(document, 'webkitFullscreenEnabled', { value: on, configurable: true });
  }, fullscreen);
  await page.goto(`${baseURL}${E2E_QUERY}`);
  await page.evaluate((key) => localStorage.removeItem(key), KEY);
  await page.reload();
  await waitForHook(page);
  return { context, page };
}

test('E and a click toggle FULL / REDUCED, and the choice survives a reload', async ({ game }) => {
  const { page } = game;
  await openSettings(page);
  expect(await valueText(page)).toBe('FULL');
  expect(await stored(page)).toBe(false);
  await pressKey(page, 'e');
  expect(await stored(page)).toBe(true);
  expect(await valueText(page)).toBe('REDUCED');
  await page.reload();
  await waitForHook(page);
  expect(await stored(page)).toBe(true);
  await openSettings(page);
  expect(await valueText(page)).toBe('REDUCED');
  const at = await page.evaluate(() => {
    const t = window.__arena.textLayout().texts.find((x) => x.text === 'EFFECTS');
    return { x: t.x + 20, y: t.y + 8 };
  });
  await page.locator('#game canvas').click({ position: at });
  expect(await stored(page)).toBe(false);
  expect(await valueText(page)).toBe('FULL');
});

for (const [name, options] of [
  ['desktop 800x600', DESKTOP],
  ['phone 844x390', TOUCH],
]) {
  for (const fullscreen of [true, false]) {
    test(`layout: ${name}, fullscreen row ${fullscreen ? 'shown' : 'hidden'}`, async ({
      browser,
      baseURL,
    }) => {
      const { context, page } = await boot(browser, baseURL, options, fullscreen);
      try {
        await openSettings(page);
        for (const reduced of [false, true]) {
          if (reduced) {
            await page.evaluate((key) => {
              const save = window.__arena.save;
              save.settings.reduceEffects = true;
              localStorage.setItem(key, JSON.stringify(save));
            }, KEY);
            await page.reload();
            await waitForHook(page);
            await openSettings(page);
          }
          const l = await layout(page);
          expect(findLayoutIssues(l, `settings-${name}`)).toEqual([]);
          const own = l.texts.filter((t) => ['EFFECTS', 'E', 'FULL', 'REDUCED'].includes(t.text));
          expect(own.length).toBeGreaterThanOrEqual(2);
          for (const t of own) {
            const clear =
              t.x + t.w <= CONTROLS_SLOT.x ||
              t.y + t.h <= CONTROLS_SLOT.y ||
              t.y >= CONTROLS_SLOT.y + CONTROLS_SLOT.h;
            expect(clear, `${t.text} clears the CONTROLS slot`).toBe(true);
          }
          if (SHOTS) {
            await waitSteps(page, 4);
            const tag = `${name.split(' ')[1]}-${fullscreen ? 'fs' : 'nofs'}-${reduced ? 'reduced' : 'full'}`;
            await page.screenshot({ path: `${SHOTS}/settings-${tag}.png` });
          }
        }
      } finally {
        await context.close();
      }
    });
  }
}

async function startRun(page, query = '') {
  await page.goto(`${BASE_QUERY}&seed=7${query}`);
  await waitForHook(page);
  await page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
  await page.waitForFunction(() => window.__arena.state?.player);
  await page.evaluate(() => {
    window.__arena.control.holdSpawns();
    window.__arena.control.clearEnemies();
  });
  await waitSteps(page, 3);
}

// Kills a staged foe and watches time on every animation frame until the stop is over.
function killAndWatch(page, type) {
  return page.evaluate(async (foe) => {
    const a = window.__arena;
    a.control.spawnFoe(foe, 300, 300);
    a.control.hitFoes(999);
    const first = a.state.hitStop;
    const seen = [first.clock];
    let guard = 0;
    while (a.state.hitStop.active && guard++ < 300) {
      await new Promise((r) => requestAnimationFrame(r));
      seen.push(a.state.hitStop.clock);
    }
    const end = a.state.hitStop;
    return { first, seen, end };
  }, type);
}

test('a tank kill freezes time for the configured frames, then timeScale is back to 1', async ({
  page,
}) => {
  await startRun(page);
  const r = await killAndWatch(page, 'Tank');
  expect(r.first.active).toBe(true);
  expect(r.first.clock).toBe(0);
  expect(r.first.world).toBeGreaterThan(1000);
  expect(r.end.active).toBe(false);
  expect(r.end.clock).toBe(1);
  expect(r.end.world).toBe(1);
  expect(r.end.frozenFrames).toBe(r.end.configFrames);
  expect(r.end.started).toBe(1);
  expect(await page.evaluate(() => window.__arena.errors)).toEqual([]);
});

test('with Reduce effects on, the same kill starts no stop', async ({ page }) => {
  await startRun(page, '&reduceEffects=1');
  const r = await killAndWatch(page, 'Tank');
  expect(r.first.active).toBe(false);
  expect(r.first.clock).toBe(1);
  expect(r.end.started).toBe(0);
  expect(r.end.reduced).toBe(true);
});

test('a swarmer kill is not a big kill: no stop', async ({ page }) => {
  await startRun(page);
  const r = await killAndWatch(page, 'Swarmer');
  expect(r.first.active).toBe(false);
  expect(r.end.started).toBe(0);
});

test('pausing during a stop leaves time at 1', async ({ page }) => {
  await startRun(page);
  const out = await page.evaluate(() => {
    const a = window.__arena;
    a.control.spawnFoe('Tank', 300, 300);
    a.control.hitFoes(999);
    const during = a.state.hitStop.active;
    a.control.togglePause?.();
    const gs = a.state.hitStop;
    return { during, clock: gs.clock, world: gs.world, active: gs.active };
  });
  expect(out.during).toBe(true);
  expect(out.active).toBe(false);
  expect(out.clock).toBe(1);
  expect(out.world).toBe(1);
});
