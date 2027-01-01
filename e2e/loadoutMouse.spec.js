import { E2E_QUERY, expect, test, waitForHook } from './fixtures.js';

// AF-0304: on desktop the Loadout screen answers the mouse. A click on a slot
// row selects it (like up/down) and a click on the `<` / `>` of the value cycles
// it (like left/right). Nothing new is drawn.

async function openLoadout(page) {
  await page.goto(E2E_QUERY);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem(
      'arenaFight.save.v1',
      JSON.stringify({ version: 6, ownedWeapons: ['pistol', 'burst'] }),
    );
  });
  await page.reload();
  await waitForHook(page);
  await page.evaluate(() => window.__arena.control.startScene('LoadoutScene', {}));
  await page.waitForFunction(() => window.__arena.activeSceneKeys.includes('LoadoutScene'));
  await page.waitForTimeout(500);
}

const texts = async (page) => (await page.evaluate(() => window.__arena.textLayout())).texts;
const selectedLabel = async (page) =>
  (await texts(page)).find((t) => t.scene === 'LoadoutScene' && t.text.startsWith('▶ '))?.text;

// Clicks game coordinates (the desktop canvas is 800x600 at 1:1).
async function clickAt(page, x, y) {
  const r = await page.evaluate(() => {
    const b = document.querySelector('#game canvas').getBoundingClientRect();
    return { x: b.x, y: b.y, w: b.width, h: b.height };
  });
  await page.mouse.click(r.x + (x * r.w) / 800, r.y + (y * r.h) / 600);
}

test.describe('loadout mouse (desktop)', () => {
  test('clicking a row selects it and the > glyph cycles the value', async ({ page, errors }) => {
    await openLoadout(page);
    expect(await selectedLabel(page)).toBe('▶ WEAPON 1');

    const label = (await texts(page)).find((t) => t.text.endsWith('WEAPON 2'));
    await clickAt(page, label.x + 20, label.y + 8);
    await page.waitForTimeout(200);
    expect(await selectedLabel(page)).toBe('▶ WEAPON 2');

    // The value text reads "< (empty) >"; click its last character.
    const value = (await texts(page)).find((t) => t.text === '< (empty) >');
    await clickAt(page, value.x + value.w - 8, value.y + value.h / 2);
    await page.waitForTimeout(200);
    const save = await page.evaluate(() => window.__arena.save);
    expect(save.loadout.weapons).toEqual(['pistol', 'burst']);
    expect((await texts(page)).some((t) => t.text === '< Burst >')).toBe(true);

    // The < glyph steps back to the empty slot.
    const burst = (await texts(page)).find((t) => t.text === '< Burst >');
    await clickAt(page, burst.x + 8, burst.y + burst.h / 2);
    await page.waitForTimeout(200);
    expect((await page.evaluate(() => window.__arena.save)).loadout.weapons).toEqual([
      'pistol',
      null,
    ]);
    expect(errors.messages).toEqual([]);
  });
});
