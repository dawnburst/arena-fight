import { quantizeTint } from '../src/canvasTint.js';
import { CFG } from '../src/config.js';
import { BASE_QUERY, expect, test, waitForHook, waitSteps } from './fixtures.js';

// AF-0225: the Canvas renderer draws no tints by itself (src/canvasTint.js).
// These read the pixels of the game canvas: hearts, a warning flash, a damage tint.

const HEART = 0xff5252;
// Windup flashes alternate the untinted sprite and one dark tint (AF-0338).
const UNTINTED = 0xffffff;
const FIRECASTER_TINTS = [UNTINTED, CFG.firecaster.windupTint];
const BOMBER_TINTS = [UNTINTED, CFG.bomber.windupTint];

const channels = (color) => [(color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff];

const control = (page, name, ...args) =>
  page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);

// RGBA bytes of a box of the 800x600 game canvas, once the game has stepped and
// drawn again. Browser frames are not enough: with the fps cap several pass
// without a game step (AF-0231).
async function pixels(page, box) {
  await waitSteps(page);
  return page.evaluate(({ x, y, w, h }) => {
    const ctx = document.querySelector('#game canvas').getContext('2d');
    return Array.from(ctx.getImageData(x, y, w, h).data);
  }, box);
}

const count = (data, [r, g, b]) => {
  let n = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] === r && data[i + 1] === g && data[i + 2] === b) n++;
  }
  return n;
};

// Box of HUD heart `i`, as GameScene.renderHpPips places it on desktop.
function heartBox(i) {
  const { size, gap, y } = CFG.hud.hpPips;
  return { x: 10 + i * gap, y: y - size / 2, w: size, h: size };
}

// Pauses GameScene. The pause takes effect at the next game step, and until then
// a windup keeps setting its tint, so wait for steps before reading anything.
async function freeze(page) {
  await control(page, 'freeze');
  await waitSteps(page);
}

async function startCanvasRun(page) {
  await page.goto(`${BASE_QUERY}&renderer=canvas`);
  await waitForHook(page);
  await control(page, 'startRun', { startWave: 1 });
  await page.waitForFunction(() => window.__arena.state?.player);
  expect(
    await page.evaluate(() => document.querySelector('#game canvas').getContext('2d') !== null),
  ).toBe(true);
  // No spawns and no enemies, so nothing moves or hurts the player.
  await control(page, 'holdSpawns');
  await control(page, 'clearEnemies');
}

test('full and lost hearts are red', async ({ page, errors }) => {
  await startCanvasRun(page);
  await control(page, 'hurtPlayer', 1);
  // The lost heart pops in the flash colour, then settles into the red outline.
  await page.waitForTimeout(CFG.hud.hpPips.flashMs + 500);
  await freeze(page);

  const full = await pixels(page, heartBox(0));
  const lost = await pixels(page, heartBox(2));
  const centre = (data) => {
    const size = CFG.hud.hpPips.size;
    const i = (size / 2) * size * 4 + (size / 2) * 4;
    return data.slice(i, i + 3);
  };
  expect(centre(full)).toEqual(channels(HEART));
  expect(centre(lost)).not.toEqual(channels(HEART)); // hollow
  expect(count(full, channels(HEART))).toBeGreaterThan(40);
  expect(count(lost, channels(HEART))).toBeGreaterThan(10);
  expect(count(full, [255, 255, 255]) + count(lost, [255, 255, 255])).toBe(0);
  expect(errors.messages).toEqual([]);
});

// The staged enemy, read tinted and then untinted. Where the art covers a pixel
// fully, the tinted value is the plain one times the tint's share of each channel.
// Edge pixels blend with the arena behind and fit no tint, so most, not all, of
// the changed pixels must fit. A per-channel median does not work here: the
// green it saw came mostly from such edges, so an orange flash read as yellow
// (AF-0231).
async function expectTinted(page, allowed) {
  const [{ tint, x, y, w, h }] = await control(page, 'foes');
  expect(allowed).toContain(tint);
  // The untinted half of a flash looks like the cleared sprite: nothing to compare.
  if (tint === UNTINTED) return tint;
  const box = { x: Math.floor(x), y: Math.floor(y), w: Math.ceil(w), h: Math.ceil(h) };
  const tinted = await pixels(page, box);
  await control(page, 'foes', { clear: true });
  const plain = await pixels(page, box);

  const share = channels(quantizeTint(tint));
  let changed = 0;
  let fit = 0;
  for (let i = 0; i < plain.length; i += 4) {
    if ([0, 1, 2].every((c) => tinted[i + c] === plain[i + c])) continue;
    changed++;
    if ([0, 1, 2].every((c) => Math.abs(tinted[i + c] - (plain[i + c] * share[c]) / 255) <= 2)) {
      fit++;
    }
  }
  expect(changed).toBeGreaterThan(100);
  expect(
    fit / changed,
    `${fit} of ${changed} changed pixels fit ${tint.toString(16)}`,
  ).toBeGreaterThan(0.5);
  return tint;
}

// Waits spread over a flash period (70 ms), so both states are usually seen.
// Either state must pass; the tinted ones must also show in the pixels, and
// across the waits at least one must be tinted.
for (const [type, tints] of [
  ['Firecaster', FIRECASTER_TINTS],
  ['Bomber', BOMBER_TINTS],
]) {
  test(`a ${type} windup flash tints the enemy`, async ({ page, errors }) => {
    await startCanvasRun(page);
    await control(page, 'spawnFoe', type, 400, 150, { windup: true });
    const seen = new Set();
    for (const wait of [200, 235, 270, 305]) {
      await control(page, 'freeze', false);
      await page.waitForTimeout(wait);
      await freeze(page);
      seen.add(await expectTinted(page, tints));
    }
    expect(seen.has(tints[1]), `dark tint never seen, saw ${[...seen]}`).toBe(true);
    expect(errors.messages).toEqual([]);
  });
}

test('a damage tint shows on a hurt enemy', async ({ page, errors }) => {
  await startCanvasRun(page);
  await control(page, 'spawnFoe', 'Tank', 400, 150, { hurt: true });
  await freeze(page);
  const [{ tint }] = await control(page, 'foes');
  expect(tint).not.toBe(0xffffff);
  await expectTinted(page, [tint]);
  expect(errors.messages).toEqual([]);
});
