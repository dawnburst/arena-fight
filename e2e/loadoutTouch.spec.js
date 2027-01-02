import { E2E_QUERY, expect, test } from './fixtures.js';

// AF-0306: on a phone the Loadout ◀/▶ cyclers are small (38 logical = ~24 CSS px
// at 0.63x). Invisible larger zones sit under the drawn boxes: a tap 16 CSS px off
// the arrow centre still cycles, and a tap on the description only selects the row.

const PHONES = [
  ['844x390', { width: 844, height: 390 }],
  ['667x375', { width: 667, height: 375 }],
];
const OFF_CSS = 16;

async function openLoadout(browser, baseURL, viewport) {
  const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.goto(`${baseURL}${E2E_QUERY}&seed=7`);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem(
      'arenaFight.save.v1',
      JSON.stringify({ version: 6, ownedWeapons: ['pistol', 'burst'] }),
    );
  });
  await page.reload();
  await page.waitForFunction(() => window.__arena?.activeSceneKeys?.length > 0, null, {
    timeout: 30_000,
  });
  await page.evaluate(() => window.__arena.control.startScene('LoadoutScene', {}));
  await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('LoadoutScene'));
  await page.waitForTimeout(600);
  return { context, page };
}

const texts = async (page) => (await page.evaluate(() => window.__arena.textLayout())).texts;
const weapon1 = async (page) => (await page.evaluate(() => window.__arena.save)).loadout.weapons[0];
const selectedLabel = async (page) =>
  (await texts(page)).find((t) => t.scene === 'LoadoutScene' && t.text.startsWith('▶ '))?.text;

// Page-CSS point of a logical canvas point, and the CSS size of one logical px.
async function mapper(page) {
  const r = await page.evaluate(() => {
    const b = document.querySelector('#game canvas').getBoundingClientRect();
    return { x: b.x, y: b.y, h: b.height };
  });
  const k = r.h / 600;
  return { k, at: (lx, ly) => ({ x: r.x + lx * k, y: r.y + ly * k }) };
}

for (const [name, viewport] of PHONES) {
  test.describe(`loadout touch arrows ${name}`, () => {
    test('taps 16 CSS px off the arrows still cycle the value', async ({
      browser,
      baseURL,
      errors,
    }) => {
      const { context, page } = await openLoadout(browser, baseURL, viewport);
      const { k, at } = await mapper(page);
      expect(k).toBeGreaterThan(0.6);
      expect(k).toBeLessThan(0.67);
      const off = OFF_CSS / k;

      // The WEAPON 1 value line (y 108, x 296): its width changes with the name, so
      // the ▶ centre is read again before every tap.
      const geometry = async () => {
        const v = (await texts(page)).find(
          (t) => t.scene === 'LoadoutScene' && t.x === 296 && t.y === 108,
        );
        expect(v, 'WEAPON 1 value text').toBeTruthy();
        return { cy: v.y + 15, rightCx: v.x + v.w + 12 + 19, leftCx: 296 - 29 };
      };

      const tap = async (pick) => {
        const before = await weapon1(page);
        const g = await geometry();
        const [lx, ly] = pick(g);
        const p = at(lx, ly);
        await page.touchscreen.tap(p.x, p.y);
        await page.waitForTimeout(250);
        expect(await weapon1(page), `tap at ${lx.toFixed(0)},${ly.toFixed(0)}`).not.toBe(before);
      };

      await tap((g) => [g.rightCx, g.cy]); // the arrow centre (baseline)
      await tap((g) => [g.rightCx + off, g.cy]); // right of ▶
      await tap((g) => [g.rightCx, g.cy + off]); // below ▶
      await tap((g) => [g.rightCx, g.cy - off]); // above ▶
      await tap((g) => [g.leftCx + off, g.cy]); // right of ◀
      await context.close();
      expect(errors.messages).toEqual([]);
    });

    test('a tap on the description line only selects the row', async ({ browser, baseURL }) => {
      const { context, page } = await openLoadout(browser, baseURL, viewport);
      const { at } = await mapper(page);
      const value = (await texts(page)).find(
        (t) => t.scene === 'LoadoutScene' && t.text === '(empty)',
      );
      expect(value).toBeTruthy();
      expect(await selectedLabel(page)).toBe('▶ WEAPON 1');
      const saveBefore = await page.evaluate(() => window.__arena.save.loadout);
      // Left of the value end, on the description line of WEAPON 2.
      const p = at(value.x + value.w / 2, value.y + 46 + 7);
      await page.touchscreen.tap(p.x, p.y);
      await page.waitForTimeout(250);
      expect(await selectedLabel(page)).toBe('▶ WEAPON 2');
      expect((await page.evaluate(() => window.__arena.save)).loadout).toEqual(saveBefore);
      await context.close();
    });
  });
}
