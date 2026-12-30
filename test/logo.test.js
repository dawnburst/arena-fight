import { describe, expect, it, vi } from 'vitest';
import { addLogo, hasLogo, LOGO_HEIGHT, LOGO_KEY, LOGO_WIDTH, preloadLogo } from '../src/logo.js';

function fakeScene(present) {
  const image = { setOrigin: vi.fn(() => image), setDisplaySize: vi.fn(() => image) };
  const texture = { setFilter: vi.fn() };
  return {
    image,
    texture,
    textures: { exists: vi.fn(() => present), get: vi.fn(() => texture) },
    add: { image: vi.fn(() => image) },
    load: { image: vi.fn() },
  };
}

describe('logo (AF-0250)', () => {
  it('is drawn at 360x60 with NEAREST filtering when the texture exists', () => {
    const scene = fakeScene(true);
    expect(hasLogo(scene)).toBe(true);
    expect(addLogo(scene, 58, 70)).toBe(scene.image);
    expect(scene.add.image).toHaveBeenCalledWith(58, 70, LOGO_KEY);
    expect(scene.image.setDisplaySize).toHaveBeenCalledWith(LOGO_WIDTH, LOGO_HEIGHT);
    expect([LOGO_WIDTH, LOGO_HEIGHT]).toEqual([360, 60]);
    expect(scene.texture.setFilter).toHaveBeenCalledWith(1);
  });

  it('returns null and draws nothing when the texture is missing', () => {
    const scene = fakeScene(false);
    expect(hasLogo(scene)).toBe(false);
    expect(addLogo(scene, 58, 70)).toBeNull();
    expect(scene.add.image).not.toHaveBeenCalled();
  });

  it('preloads only when not yet loaded', () => {
    const missing = fakeScene(false);
    preloadLogo(missing);
    expect(missing.load.image).toHaveBeenCalledTimes(1);
    expect(missing.load.image.mock.calls[0][0]).toBe(LOGO_KEY);
    const loaded = fakeScene(true);
    preloadLogo(loaded);
    expect(loaded.load.image).not.toHaveBeenCalled();
  });
});
