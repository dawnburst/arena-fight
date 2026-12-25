import { quantizeTint } from '../src/canvasTint.js';
import { CFG } from '../src/config.js';
import { BASE_QUERY, expect, test, waitForHook } from './fixtures.js';

// AF-0225: the Canvas renderer draws no tints by itself (src/canvasTint.js).
// These read the pixels of the game canvas: hearts, a warning flash, a damage tint.

const HEART = 0xff5252;
const WARNING_TINTS = [0xfff176, 0xff7043]; // firecaster windup

const channels = (color) => [(color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff];

const control = (page, name, ...args) =>
  page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);

// RGBA bytes of a box of the 800x600 game canvas, after two more drawn frames.
function pixels(page, box) {
  return page.evaluate(async ({ x, y, w, h }) => {
    for (let i = 0; i < 4; i++) await new Promise((done) => requestAnimationFrame(done));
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
  await control(page, 'freeze');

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

// The staged enemy, read tinted and then untinted: the pixels that change are
// its art, and they change by the tint's share of each channel.
async function expectTinted(page, allowed) {
  const [{ tint, x, y, w, h }] = await control(page, 'foes');
  expect(allowed).toContain(tint);
  const box = { x: Math.floor(x), y: Math.floor(y), w: Math.ceil(w), h: Math.ceil(h) };
  const tinted = await pixels(page, box);
  await control(page, 'foes', { clear: true });
  const plain = await pixels(page, box);

  const ratios = [[], [], []];
  let changed = 0;
  for (let i = 0; i < plain.length; i += 4) {
    if ([0, 1, 2].every((c) => tinted[i + c] === plain[i + c])) continue;
    changed++;
    for (let c = 0; c < 3; c++) {
      if (plain[i + c] > 60) ratios[c].push(tinted[i + c] / plain[i + c]);
    }
  }
  expect(changed).toBeGreaterThan(100);
  channels(quantizeTint(tint)).forEach((want, c) => {
    const sorted = ratios[c].sort((a, b) => a - b);
    expect(sorted[Math.floor(sorted.length / 2)]).toBeCloseTo(want / 255, 1);
  });
}

test('a warning flash tints the enemy', async ({ page, errors }) => {
  await startCanvasRun(page);
  await control(page, 'spawnFoe', 'Firecaster', 400, 150, { windup: true });
  await page.waitForTimeout(200);
  await control(page, 'freeze');
  await expectTinted(page, WARNING_TINTS);
  expect(errors.messages).toEqual([]);
});

test('a damage tint shows on a hurt enemy', async ({ page, errors }) => {
  await startCanvasRun(page);
  await control(page, 'spawnFoe', 'Tank', 400, 150, { hurt: true });
  await control(page, 'freeze');
  const [{ tint }] = await control(page, 'foes');
  expect(tint).not.toBe(0xffffff);
  await expectTinted(page, [tint]);
  expect(errors.messages).toEqual([]);
});
