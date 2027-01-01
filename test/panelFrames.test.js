import { afterEach, describe, expect, it, vi } from 'vitest';
import { sliceRects } from '../src/buttonFrames.js';
import {
  addPanelFrame,
  MAX_PANEL_TEXTURES,
  PANEL_SOURCE,
  panelFramesBuilt,
  panelSlice,
  panelTexture,
  panelTextureKey,
  preloadPanelFrame,
} from '../src/panelFrames.js';

function makeScene({ source = true } = {}) {
  const map = new Map();
  if (source) {
    const image = { width: 48, height: 48 };
    map.set(PANEL_SOURCE.key, { getSourceImage: () => image });
  }
  const textures = {
    exists: (key) => map.has(key),
    get: (key) => map.get(key),
    remove: vi.fn((key) => map.delete(key)),
    createCanvas: vi.fn((key) => {
      const ctx = { drawImage: vi.fn() };
      const texture = { getContext: () => ctx, refresh: vi.fn(), setFilter: vi.fn() };
      map.set(key, texture);
      return texture;
    }),
  };
  const makeImage = () => {
    const img = { texture: null, once: vi.fn() };
    img.setOrigin = () => img;
    img.setDepth = () => img;
    return img;
  };
  const add = { image: vi.fn(() => makeImage()) };
  return { textures, map, add, load: { image: vi.fn() } };
}

const context = {
  drawImage: vi.fn(),
  getImageData: () => ({ data: Uint8ClampedArray.from([255, 255, 255, 255]) }),
  putImageData: vi.fn(),
};
vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => context);
afterEach(() => context.drawImage.mockClear());

describe('panel slice', () => {
  it('is 16 px unless the panel is too small for two slices', () => {
    expect(panelSlice(300, 200)).toBe(16);
    expect(panelSlice(300, 26)).toBe(13);
    expect(panelSlice(300, 1)).toBe(1);
  });

  it('covers a thin panel without gaps or negative spans', () => {
    const rects = sliceRects(48, 48, panelSlice(300, 26), 300, 26);
    expect(rects.every((r) => r[6] >= 0 && r[7] >= 0)).toBe(true);
    expect(rects.reduce((sum, r) => sum + r[6] * r[7], 0)).toBe(300 * 26);
  });

  it('keys by size and colour', () => {
    expect(panelTextureKey(198, 64, 0xffffff)).toBe('panelframe-198x64-ffffff');
  });
});

describe('panel frame cache', () => {
  it('composes once per size and reuses it', () => {
    const scene = makeScene();
    const before = panelFramesBuilt();
    const key = panelTexture(scene, { width: 198, height: 198 });
    expect(panelTexture(scene, { width: 198, height: 198 })).toBe(key);
    expect(panelFramesBuilt()).toBe(before + 1);
    expect(scene.textures.createCanvas).toHaveBeenCalledTimes(1);
  });

  it('keeps the cache bounded', () => {
    const scene = makeScene();
    for (let i = 0; i < MAX_PANEL_TEXTURES + 8; i++) {
      panelTexture(scene, { width: 100 + i, height: 60 });
    }
    expect(scene.textures.remove).toHaveBeenCalled();
    expect(scene.map.size).toBeLessThanOrEqual(MAX_PANEL_TEXTURES + 1);
  });

  it('returns null for an empty size', () => {
    expect(panelTexture(makeScene(), { width: 0, height: 20 })).toBeNull();
  });
});

describe('missing art fallback', () => {
  it('adds nothing and builds nothing', () => {
    const scene = makeScene({ source: false });
    const before = panelFramesBuilt();
    expect(panelTexture(scene, { width: 200, height: 100 })).toBeNull();
    expect(addPanelFrame(scene, { x: 48, y: 128, w: 200, h: 100 })).toBeNull();
    expect(scene.add.image).not.toHaveBeenCalled();
    expect(scene.textures.createCanvas).not.toHaveBeenCalled();
    expect(panelFramesBuilt()).toBe(before);
  });

  it('places the frame on the given rectangle when the art exists', () => {
    const scene = makeScene();
    expect(addPanelFrame(scene, { x: 48, y: 128, w: 200, h: 100 })).not.toBeNull();
    expect(scene.add.image).toHaveBeenCalledWith(48, 128, 'panelframe-200x100-ffffff');
  });

  it('loads the source through assetPath once', () => {
    const scene = makeScene({ source: false });
    preloadPanelFrame(scene);
    expect(scene.load.image).toHaveBeenCalledWith(
      PANEL_SOURCE.key,
      expect.stringContaining('assets/ui/panel.png'),
    );
  });
});
