import { describe, expect, it, vi } from 'vitest';
import { createTintCache, installCanvasTint, quantizeTint, tintPixels } from '../src/canvasTint.js';

// A canvas whose context holds one RGBA value in every pixel.
function fakeCanvas(pixel = [200, 100, 50, 128]) {
  return (width, height) => {
    const canvas = { width, height, data: null };
    const drawImage = vi.fn();
    canvas.drawImage = drawImage;
    canvas.getContext = () => ({
      drawImage,
      getImageData: () => ({
        data: Uint8ClampedArray.from({ length: width * height * 4 }, (_, i) => pixel[i % 4]),
      }),
      putImageData: (image) => {
        canvas.data = image.data;
      },
    });
    return canvas;
  };
}

function makeFrame(key = 'heart', size = 4) {
  return {
    texture: { key },
    source: { image: {}, resolution: 1, scaleMode: 0 },
    canvasData: { x: 64, y: 0 },
    cutX: 64,
    cutY: 0,
    cutWidth: size,
    cutHeight: size,
    x: 1,
    y: 2,
    realWidth: size + 2,
    realHeight: size + 4,
    customPivot: false,
  };
}

function makeGame(type = 1) {
  const draw = vi.fn();
  const handlers = {};
  const game = {
    renderer: { type, batchSprite: draw },
    textures: {
      on: (event, fn) => {
        handlers[event] = fn;
      },
    },
  };
  return { game, draw, handlers };
}

const drawn = (game, sprite, frame = makeFrame()) => {
  game.renderer.batchSprite(sprite, frame, 'camera', 'parent');
};

describe('quantizeTint', () => {
  it('keeps black, white and the heart red', () => {
    for (const color of [0x000000, 0xffffff, 0xff5252]) expect(quantizeTint(color)).toBe(color);
  });

  it('stays within 7 of 255 per channel and merges near colours', () => {
    for (let c = 0; c < 256; c++) {
      expect(Math.abs((quantizeTint(c) & 0xff) - c)).toBeLessThanOrEqual(7);
    }
    expect(quantizeTint(0xe0b0b0)).toBe(quantizeTint(0xe2b3b5));
  });
});

describe('tintPixels', () => {
  it('multiplies the colour and keeps alpha, including transparent pixels', () => {
    const data = [255, 255, 255, 255, 200, 100, 50, 128, 10, 20, 30, 0];
    tintPixels(data, 0xff8000);
    expect(data.slice(0, 8)).toEqual([255, 128, 0, 255, 200, 50, 0, 128]);
    expect(data[11]).toBe(0);
  });

  it('replaces the colour for a fill tint', () => {
    expect(tintPixels([200, 100, 50, 128], 0x102030, true)).toEqual([16, 32, 48, 128]);
  });
});

describe('createTintCache', () => {
  it('builds a tinted copy of just the frame, keeping its trim and size', () => {
    const frame = makeFrame();
    const tinted = createTintCache({ createCanvas: fakeCanvas() }).get(frame, 0xff0000, false);
    expect(tinted).toMatchObject({
      canvasData: { x: 0, y: 0 },
      cutWidth: 4,
      cutHeight: 4,
      x: 1,
      y: 2,
      realWidth: 6,
      realHeight: 8,
    });
    expect([...tinted.source.image.data.slice(0, 4)]).toEqual([200, 0, 0, 128]);
    // Only this frame's cell of the sprite sheet is copied.
    expect(tinted.source.image.drawImage).toHaveBeenCalledExactlyOnceWith(
      frame.source.image,
      64,
      0,
      4,
      4,
      0,
      0,
      4,
      4,
    );
  });

  it('reuses a copy per frame, colour and mode', () => {
    const cache = createTintCache({ createCanvas: fakeCanvas() });
    const frame = makeFrame();
    const first = cache.get(frame, 0xff0000, false);
    expect(cache.get(frame, 0xff0000, false)).toBe(first);
    expect(cache.get(frame, 0xff0000, true)).not.toBe(first);
    expect(cache.get(frame, 0x00ff00, false)).not.toBe(first);
    expect(cache.size).toBe(3);
  });

  it('never gives a regenerated texture the old copy', () => {
    const cache = createTintCache({ createCanvas: fakeCanvas() });
    const old = cache.get(makeFrame('heart'), 0xff0000, false);
    expect(cache.get(makeFrame('heart'), 0xff0000, false)).not.toBe(old);
  });

  it('forgets every copy of a removed texture', () => {
    const cache = createTintCache({ createCanvas: fakeCanvas() });
    cache.get(makeFrame('a'), 0xff0000, false);
    cache.get(makeFrame('b'), 0xff0000, false);
    cache.forget('a');
    expect(cache.size).toBe(1);
    expect(cache.pixels).toBe(16);
  });

  it('evicts the least recently used copies above the pixel budget', () => {
    const cache = createTintCache({ maxPixels: 32, createCanvas: fakeCanvas() });
    const [a, b, c] = [makeFrame('a'), makeFrame('b'), makeFrame('c')];
    const tintedA = cache.get(a, 0xff0000, false);
    const tintedB = cache.get(b, 0xff0000, false);
    cache.get(a, 0xff0000, false); // a is now newer than b
    cache.get(c, 0xff0000, false);
    expect(cache.pixels).toBe(32);
    expect(cache.get(a, 0xff0000, false)).toBe(tintedA);
    expect(cache.get(b, 0xff0000, false)).not.toBe(tintedB);
  });

  it('keeps the newest copy even when it alone exceeds the budget', () => {
    const cache = createTintCache({ maxPixels: 4, createCanvas: fakeCanvas() });
    const frame = makeFrame();
    const tinted = cache.get(frame, 0xff0000, false);
    expect(cache.get(frame, 0xff0000, false)).toBe(tinted);
  });
});

describe('installCanvasTint', () => {
  const options = { createCanvas: fakeCanvas() };

  it('leaves WebGL, headless and their draw method alone', () => {
    const { game, draw } = makeGame(2);
    expect(installCanvasTint(game, options)).toBeNull();
    expect(game.renderer.batchSprite).toBe(draw);
    expect(installCanvasTint({ renderer: null }, options)).toBeNull();
  });

  it('draws a tinted copy for a tinted object, with the other arguments intact', () => {
    const { game, draw } = makeGame();
    installCanvasTint(game, options);
    const sprite = { tintTopLeft: 0xff5252, tintFill: false };
    const frame = makeFrame();
    drawn(game, sprite, frame);
    const [gotSprite, gotFrame, camera, parent] = draw.mock.calls[0];
    expect([gotSprite, camera, parent]).toEqual([sprite, 'camera', 'parent']);
    expect(gotFrame).not.toBe(frame);
  });

  it('applies a white fill tint', () => {
    const { game, draw } = makeGame();
    installCanvasTint(game, options);
    const frame = makeFrame();
    drawn(game, { tintTopLeft: 0xffffff, tintFill: true }, frame);
    expect(draw.mock.calls[0][1]).not.toBe(frame);
  });

  it.each([
    ['an untinted object', { tintTopLeft: 0xffffff, tintFill: false }],
    ['an object without tint support', {}],
    ['text, whose canvas is redrawn in place', { tintTopLeft: 0x404040, type: 'Text' }],
    ['a cropped object', { tintTopLeft: 0x404040, isCropped: true }],
  ])('draws the original frame for %s', (_, sprite) => {
    const { game, draw } = makeGame();
    const cache = installCanvasTint(game, options);
    const frame = makeFrame();
    drawn(game, sprite, frame);
    expect(draw.mock.calls[0][1]).toBe(frame);
    expect(cache.size).toBe(0);
  });

  it('frees copies when their texture is removed', () => {
    const { game, handlers } = makeGame();
    const cache = installCanvasTint(game, options);
    drawn(game, { tintTopLeft: 0x404040 });
    handlers.removetexture('heart');
    expect(cache.size).toBe(0);
  });
});
