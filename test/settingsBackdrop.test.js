import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({
  default: {
    Scene: class {},
    Scenes: { Events: {} },
    Scale: { Events: {} },
    Display: {},
    Math: {
      Wrap: (v, min, max) => ((((v - min) % (max - min)) + (max - min)) % (max - min)) + min,
      Clamp: (v, min, max) => Math.min(max, Math.max(min, v)),
    },
  },
}));
vi.mock('../src/audio.js', () => ({
  playSfx: vi.fn(),
  preloadSfx: vi.fn(),
  preloadMusic: vi.fn(),
  syncMusic: vi.fn(),
}));

const { default: SettingsScene } = await import('../src/scenes/SettingsScene.js');
const { ARENA_BACKGROUNDS, backgroundKey } = await import('../src/backgrounds.js');
const { Save } = await import('../src/save.js');

function fakeImage(key) {
  const img = {
    texture: { key },
    setTexture(k) {
      img.texture.key = k;
      return img;
    },
    setOrigin: () => img,
    setPosition: () => img,
    setScale: () => img,
  };
  return img;
}

describe('SettingsScene backdrop follows the applied background (AF-0183)', () => {
  let scene;
  let backdrop;
  beforeEach(() => {
    vi.spyOn(Save, 'setBackground').mockImplementation(() => {});
    backdrop = fakeImage(backgroundKey(ARENA_BACKGROUNDS[0].id));
    scene = new SettingsScene();
    scene.backdrop = backdrop;
    scene.selectedIndex = 0;
    scene.scale = { width: 800, height: 600 };
    scene.textures = { get: () => ({ getSourceImage: () => ({ width: 1024, height: 768 }) }) };
    scene.refresh = vi.fn();
  });

  it('applySelection retextures the existing backdrop image', () => {
    expect(ARENA_BACKGROUNDS.length).toBeGreaterThan(1);
    scene.applySelection(1);
    expect(scene.backdrop).toBe(backdrop);
    expect(backdrop.texture.key).toBe(backgroundKey(ARENA_BACKGROUNDS[1].id));
  });

  it('select (hover/arrow) leaves the backdrop alone', () => {
    scene.select(1);
    expect(backdrop.texture.key).toBe(backgroundKey(ARENA_BACKGROUNDS[0].id));
  });
});
