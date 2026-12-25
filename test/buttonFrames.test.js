import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addButtonFrame,
  colorRim,
  FRAME_SOURCES,
  framesBuilt,
  frameTexture,
  frameTextureKey,
  MAX_FRAME_TEXTURES,
  preloadButtonFrames,
  prepareButtonFrames,
  showButtonFrame,
  sliceRects,
} from '../src/buttonFrames.js';

// A texture manager with the two source images, unless `sources` is false.
function makeScene({ sources = true } = {}) {
  const map = new Map();
  if (sources) {
    for (const { key } of Object.values(FRAME_SOURCES)) {
      const image = { width: 48, height: 48, key };
      map.set(key, { getSourceImage: () => image });
    }
  }
  const textures = {
    exists: (key) => map.has(key),
    get: (key) => map.get(key),
    remove: vi.fn((key) => map.delete(key)),
    createCanvas: vi.fn((key) => {
      const context = { drawImage: vi.fn() };
      const texture = { getContext: () => context, refresh: vi.fn(), setFilter: vi.fn() };
      map.set(key, texture);
      return texture;
    }),
  };
  return { textures, map, load: { image: vi.fn() } };
}

function makeImage() {
  const image = {
    texture: null,
    alpha: null,
    setTexture(key) {
      image.texture = { key };
      return image;
    },
    setAlpha(a) {
      image.alpha = a;
      return image;
    },
    once: vi.fn(),
  };
  return image;
}

const context = {
  drawImage: vi.fn(),
  getImageData: () => ({ data: Uint8ClampedArray.from([255, 255, 255, 255]) }),
  putImageData: vi.fn(),
};
vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => context);
afterEach(() => {
  context.drawImage.mockClear();
  context.putImageData.mockClear();
});

const spec = { width: 220, height: 46, color: 0x69f0ae, selected: false };

describe('button frame slices', () => {
  const rects = sliceRects(48, 48, 16, 224, 50);

  it('keeps the four corners at their own size', () => {
    for (const i of [0, 2, 6, 8]) {
      const [, , sw, sh, , , dw, dh] = rects[i];
      expect([sw, sh, dw, dh]).toEqual([16, 16, 16, 16]);
    }
    expect(rects[8]).toEqual([32, 32, 16, 16, 208, 34, 16, 16]);
  });

  it('stretches edges along one axis and covers the box without gaps', () => {
    expect(rects[1]).toEqual([16, 0, 16, 16, 16, 0, 192, 16]);
    expect(rects[3]).toEqual([0, 16, 16, 16, 0, 16, 16, 18]);
    expect(rects.reduce((sum, r) => sum + r[6] * r[7], 0)).toBe(224 * 50);
  });
});

describe('rim colouring', () => {
  it('multiplies the light rim and leaves the outline, centre and alpha', () => {
    const data = Uint8ClampedArray.from([
      255, 255, 255, 255, 224, 224, 224, 255, 20, 20, 20, 255, 16, 23, 16, 255, 0, 0, 0, 0,
    ]);
    colorRim(data, 0x80d8ff);
    expect([...data]).toEqual([
      128, 216, 255, 255, 112, 190, 224, 255, 20, 20, 20, 255, 16, 23, 16, 255, 0, 0, 0, 0,
    ]);
  });
});

describe('button frame cache', () => {
  it('keys by size, colour and state', () => {
    expect(frameTextureKey(224, 50, 0x00ff00, false)).toBe('btnframe-normal-224x50-00ff00');
    expect(frameTextureKey(224, 50, 0x00ff00, true)).toBe('btnframe-selected-224x50-00ff00');
  });

  it('composes 2 px outside the box, once per key, with hard pixels', () => {
    const scene = makeScene();
    const before = framesBuilt();
    const key = frameTexture(scene, spec);
    expect(key).toBe('btnframe-normal-224x50-69f0ae');
    expect(frameTexture(scene, spec)).toBe(key);
    expect(framesBuilt() - before).toBe(1);
    expect(scene.map.get(key).setFilter).toHaveBeenCalledWith(1);
  });

  it.each([
    [false, 'ui-button'],
    [true, 'ui-button-selected'],
  ])('colours the art of its own state (selected: %s)', (selected, source) => {
    frameTexture(makeScene(), { ...spec, selected });
    expect(context.drawImage.mock.calls[0][0].key).toBe(source);
    expect([...context.putImageData.mock.calls[0][0].data]).toEqual([0x69, 0xf0, 0xae, 255]);
  });

  it('builds nothing on a selection change after preparing both states', () => {
    const scene = makeScene();
    const image = makeImage();
    prepareButtonFrames(scene, 220, 46, 0x69f0ae);
    const before = framesBuilt();
    for (const selected of [true, false, true]) {
      expect(showButtonFrame(scene, image, { ...spec, selected })).toBe(true);
    }
    expect(framesBuilt()).toBe(before);
    expect(image.once).toHaveBeenCalledTimes(2); // one listener per texture used
  });

  it('removes the oldest unused textures past the limit, never one on show', () => {
    const scene = makeScene();
    const image = makeImage();
    showButtonFrame(scene, image, spec);
    const shown = image.texture.key;
    for (let i = 0; i < MAX_FRAME_TEXTURES + 5; i++)
      frameTexture(scene, { ...spec, height: 60 + i });
    expect(scene.textures.remove).toHaveBeenCalledTimes(6);
    expect(scene.textures.exists(shown)).toBe(true);
    expect(scene.textures.exists('btnframe-normal-224x64-69f0ae')).toBe(false);
  });
});

describe('fallback to the Graphics button', () => {
  it('reports no frame without the art', () => {
    const scene = makeScene({ sources: false });
    expect(addButtonFrame(scene)).toBeNull();
    expect(frameTexture(scene, spec)).toBeNull();
    expect(showButtonFrame(scene, null, spec)).toBe(false);
    expect(scene.textures.createCanvas).not.toHaveBeenCalled();
  });

  it.each(Object.values(FRAME_SOURCES))('uses no frame at all when only $key is missing', ({
    key,
  }) => {
    const scene = makeScene();
    scene.map.delete(key);
    expect(addButtonFrame(scene)).toBeNull();
    expect(frameTexture(scene, spec)).toBeNull();
    expect(frameTexture(scene, { ...spec, selected: true })).toBeNull();
  });

  it('hides the image when a texture cannot be built', () => {
    const scene = makeScene();
    scene.textures.createCanvas = () => {
      throw new Error('no canvas');
    };
    const image = makeImage();
    expect(showButtonFrame(scene, image, spec)).toBe(false);
    expect(image.alpha).toBe(0);
  });

  it('queues only the art that is not loaded yet', () => {
    const missing = makeScene({ sources: false });
    preloadButtonFrames(missing);
    expect(missing.load.image).toHaveBeenCalledTimes(2);
    const loaded = makeScene();
    preloadButtonFrames(loaded);
    expect(loaded.load.image).not.toHaveBeenCalled();
  });
});
