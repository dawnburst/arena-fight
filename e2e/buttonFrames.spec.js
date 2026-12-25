import { expect, pressKey, test, waitForHook } from './fixtures.js';

// AF-0214: the main menu and pause buttons wear the pixel-art frames.

const frames = (page) => page.evaluate(() => window.__arena.buttonFrames());

const control = (page, name, ...args) =>
  page.evaluate(([n, a]) => window.__arena.control[n](...a), [name, args]);

const shownIn = (info, scene) => info.shown.filter((f) => f.scene === scene).map((f) => f.key);
const selectedOnes = (keys) => keys.filter((k) => k.startsWith('btnframe-selected-'));

// Pixels of the drawn game close to `color`. The rows not selected have no caret, so
// their colour comes from the button border alone.
async function pixelsOf(page, color) {
  const png = (await page.locator('#game canvas').screenshot()).toString('base64');
  return page.evaluate(
    async ([data, want]) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      const px = ctx.getImageData(0, 0, image.width, image.height).data;
      let n = 0;
      for (let i = 0; i < px.length; i += 4) {
        if (want.every((c, k) => Math.abs(px[i + k] - c) <= 24)) n++;
      }
      return n;
    },
    [png, [(color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff]],
  );
}
const TUTORIAL_BLUE = 0x80d8ff;

// GameScene started straight from the hook, without the menu, then paused.
async function pauseRun(game) {
  await control(game.page, 'startRun', { startWave: 1 });
  await game.page.waitForFunction(() => window.__arena.state?.player);
  await pressKey(game.page, 'p');
  await game.page.waitForFunction(() => window.__arena.control.probePause().paused);
}

test('menu and pause buttons use the frames, and selecting builds nothing', async ({
  game,
  errors,
}) => {
  await game.startMenu();
  const menu = await frames(game.page);
  expect(shownIn(menu, 'MainMenuScene')).toHaveLength(7);
  expect(selectedOnes(shownIn(menu, 'MainMenuScene'))).toEqual(['btnframe-selected-224x50-69f0ae']);
  expect(await pixelsOf(game.page, TUTORIAL_BLUE)).toBeGreaterThan(300);

  await pressKey(game.page, 'ArrowDown');
  await pressKey(game.page, 'ArrowDown');
  const moved = await frames(game.page);
  expect(selectedOnes(shownIn(moved, 'MainMenuScene'))).toEqual([
    'btnframe-selected-224x50-ffd54f',
  ]);
  expect(moved.built).toBe(menu.built);
  expect(moved.textures).toEqual(menu.textures);

  await pauseRun(game);
  const paused = await frames(game.page);
  expect(shownIn(paused, 'GameScene')).toHaveLength(4);
  expect(selectedOnes(shownIn(paused, 'GameScene'))).toHaveLength(1);
  await pressKey(game.page, 'ArrowDown');
  expect((await frames(game.page)).built).toBe(paused.built);

  // SETTINGS is text rows only.
  await pressKey(game.page, 'ArrowDown');
  await pressKey(game.page, 'Enter');
  expect(shownIn(await frames(game.page), 'GameScene')).toEqual([]);
  expect(errors.messages).toEqual([]);
});

test('a run started directly has the frames', async ({ game, errors }) => {
  await game.waitForScene('IntroScene');
  await pauseRun(game);
  expect(shownIn(await frames(game.page), 'GameScene')).toHaveLength(4);
  expect(errors.messages).toEqual([]);
});

test('without the frame art the Graphics buttons still work', async ({ game, errors }) => {
  await game.page.route('**/assets/ui/button*.png', (route) => route.abort());
  await game.page.reload();
  await waitForHook(game.page);
  await game.startMenu();
  expect(await pixelsOf(game.page, TUTORIAL_BLUE)).toBeGreaterThan(300); // border drawn
  await pressKey(game.page, 'ArrowDown');
  await pauseRun(game);
  await pressKey(game.page, 'ArrowDown');
  const info = await frames(game.page);
  expect(info.textures).toEqual([]);
  expect(info.shown).toEqual([]);
  await pressKey(game.page, 'ArrowUp');
  await pressKey(game.page, 'Enter'); // RESUME
  await game.page.waitForFunction(() => !window.__arena.control.probePause().paused);
  // Only the failed downloads may be reported.
  expect(errors.messages.filter((m) => !/Failed to (load resource|process file)/.test(m))).toEqual(
    [],
  );
});
