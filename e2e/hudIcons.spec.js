import { CFG } from '../src/config.js';
import { BASE_QUERY, expect, test, waitForHook, waitSteps } from './fixtures.js';

// AF-0251: the HUD icon sheet (hearts frames 0/1, shield frame 2, coin frame 3).
// With the art the hearts keep their tints (flash colour after a hit, resting
// colour afterwards) on Canvas and WebGL; without it the generated textures and
// the "¢" glyph stay; Low quality draws the same icons.

const control = (page, name, ...args) =>
  page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);
const icons = (page) => page.evaluate(() => window.__arena.hudIcons());

async function start(page, { renderer = 'canvas', quality = 'high', hide = false } = {}) {
  await page.goto(`${BASE_QUERY}&renderer=${renderer}&quality=${quality}&seed=7`);
  await waitForHook(page);
  if (hide) await control(page, 'hideTexture', 'hud-icons');
  await control(page, 'startRun', { startWave: 1 });
  await page.waitForFunction(() => window.__arena.state?.player);
  await control(page, 'holdSpawns');
  await control(page, 'clearEnemies');
  await waitSteps(page, 3);
}

// RGBA of a screenshot of `box` (game px), decoded in the page so WebGL canvases
// read the same way as Canvas ones.
async function shot(page, box) {
  const canvas = await page.locator('#game canvas').boundingBox();
  const png = await page.screenshot({
    clip: { x: canvas.x + box.x, y: canvas.y + box.y, width: box.w, height: box.h },
  });
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    return Array.from(ctx.getImageData(0, 0, c.width, c.height).data);
  }, png.toString('base64'));
}

const isRed = (r, g, b) => r > 150 && g < 110 && b < 110 && r - g > 80;
const isLight = (r, g, b) => r > 150 && g > 150 && b > 150 && Math.abs(r - g) < 25;
const count = (data, test) => {
  let n = 0;
  for (let i = 0; i < data.length; i += 4) if (test(data[i], data[i + 1], data[i + 2])) n++;
  return n;
};

function pipBox(i, grow = 1) {
  const { size, gap, y } = CFG.hud.hpPips;
  const s = size * grow;
  return { x: 10 + size / 2 + i * gap - s / 2, y: y - s / 2, w: s, h: s };
}

for (const renderer of ['canvas', 'webgl']) {
  test(`${renderer}: hearts use sheet frames, flash on a hit, then rest in the fill colour`, async ({
    page,
    errors,
  }) => {
    await start(page, { renderer });
    const before = await icons(page);
    expect(before.hearts.map((h) => [h.texture, h.frame])).toEqual(
      Array(before.hearts.length).fill(['hud-icons', 0]),
    );
    expect(before.hearts.every((h) => h.tint === CFG.hud.hpPips.fillColor)).toBe(true);
    const last = before.hearts.length - 1;

    // Hit: the lost heart pops in the flash colour. Frozen at once so the pop is read.
    await control(page, 'hurtPlayer', 1);
    await page.waitForFunction(
      ([i, flash]) => {
        const heart = window.__arena.hudIcons().hearts[i];
        if (heart.tint !== flash) return false;
        window.__arena.control.freeze(true); // stop on the pop, in the same call
        return true;
      },
      [last, CFG.hud.hpPips.flashColor],
      { polling: 'raf' },
    );
    await waitSteps(page, 2);
    const flashing = await icons(page);
    expect(flashing.hearts[last].frame).toBe(0);
    expect(flashing.hearts[last].tint).toBe(CFG.hud.hpPips.flashColor);
    const flashPx = await shot(page, pipBox(last, 1.5));
    expect(count(flashPx, isRed)).toBe(0);
    expect(count(flashPx, isLight)).toBeGreaterThan(20);
    const keptPx = await shot(page, pipBox(0));
    expect(count(keptPx, isRed)).toBeGreaterThan(40);

    // Afterwards: the lost heart is the outline frame in the resting colour.
    await control(page, 'freeze', false);
    await page.waitForTimeout(CFG.hud.hpPips.flashMs + 600);
    await control(page, 'freeze', true);
    await waitSteps(page, 2);
    const rest = await icons(page);
    expect(rest.hearts[last].frame).toBe(1);
    expect(rest.hearts[last].tint).toBe(CFG.hud.hpPips.fillColor);
    const restPx = await shot(page, pipBox(last));
    expect(count(restPx, isRed)).toBeGreaterThan(10);
    expect(count(restPx, isLight)).toBe(0);
    expect(count(restPx, isRed)).toBeLessThan(count(await shot(page, pipBox(0)), isRed));
    expect(errors.messages).toEqual([]);
  });
}

test('coin icon sits left of the live number, group centred; shield uses frame 2', async ({
  page,
  errors,
}) => {
  await start(page);
  const hud = await icons(page);
  expect(hud.coinIcon).toMatchObject({ texture: 'hud-icons', frame: 3, tinted: false });
  expect(hud.coinText.text).toBe('0');
  expect(hud.coinText.text).not.toContain('¢');
  expect(hud.coinIcon.x + hud.coinIcon.w).toBeLessThanOrEqual(hud.coinText.x);
  const left = hud.coinIcon.x;
  const right = hud.coinText.x + hud.coinText.w;
  expect(Math.abs((left + right) / 2 - 400)).toBeLessThanOrEqual(1);
  expect(hud.shield).toMatchObject({
    texture: 'hud-icons',
    frame: 2,
    tint: CFG.shieldBonus.color,
  });

  // The number is live and the group stays centred as it grows.
  await control(page, 'addCoins', 12345);
  await waitSteps(page, 3);
  const grown = await icons(page);
  expect(grown.coinText.text).toBe('12345');
  const l2 = grown.coinIcon.x;
  const r2 = grown.coinText.x + grown.coinText.w;
  expect(Math.abs((l2 + r2) / 2 - 400)).toBeLessThanOrEqual(1);
  expect(errors.messages).toEqual([]);
});

test('without the sheet the generated hearts, shield and the cent glyph stay', async ({
  page,
  errors,
}) => {
  await start(page, { hide: true });
  const hud = await icons(page);
  expect(new Set(hud.hearts.map((h) => h.texture))).toEqual(new Set(['hp-heart']));
  expect(hud.coinIcon).toBeNull();
  expect(hud.coinText.text).toBe('¢ 0');
  expect(hud.shield.texture).toBe('shield-icon');
  expect(errors.messages).toEqual([]);
});

test('quality=low draws the same icons as high', async ({ page, errors }) => {
  await start(page, { quality: 'high' });
  const high = await icons(page);
  await start(page, { quality: 'low' });
  const low = await icons(page);
  expect(low).toEqual(high);
  expect(errors.messages).toEqual([]);
});
