import { beforeEach, describe, expect, it, vi } from 'vitest';

// AF-0232: these specs exercise the supported path; happy-dom has no fullscreen API.
Object.defineProperty(document, 'fullscreenEnabled', { value: true, configurable: true });

vi.mock('phaser', () => ({
  default: {
    Scene: class {},
    Scenes: { Events: {} },
    Scale: { Events: {} },
    Display: {},
    Math: { Clamp: (v) => v },
  },
}));
vi.mock('../src/audio.js', () => ({ playSfx: vi.fn(), preloadSfx: vi.fn(), syncMusic: vi.fn() }));

const { default: SettingsScene } = await import('../src/scenes/SettingsScene.js');
const { Save } = await import('../src/save.js');

function makeScene(isFullscreen, available) {
  const scene = new SettingsScene();
  scene.refresh = vi.fn();
  scene.scale = {
    isFullscreen,
    fullscreen: { available },
    startFullscreen: vi.fn(),
    stopFullscreen: vi.fn(),
  };
  return scene;
}

describe('settings fullscreen toggle (AF-0150)', () => {
  beforeEach(() => {
    localStorage.clear();
    Save._clearCache();
  });

  it.each([
    [true, true, false],
    [true, false, false],
    [false, true, true],
    [false, false, true],
  ])('pref %s, isFullscreen %s saves %s', (pref, isFs, saved) => {
    Save.setFullscreen(pref);
    const scene = makeScene(isFs, true);
    scene.toggleFullscreenSetting();
    expect(Save.get().settings.fullscreen).toBe(saved);
    expect(scene.scale.startFullscreen).toHaveBeenCalledTimes(saved && !isFs ? 1 : 0);
    expect(scene.scale.stopFullscreen).toHaveBeenCalledTimes(!saved && isFs ? 1 : 0);
    expect(scene.refresh).toHaveBeenCalled();
  });

  it('pref ON but windowed saves OFF without entering fullscreen', () => {
    Save.setFullscreen(true);
    const scene = makeScene(false, true);
    scene.toggleFullscreenSetting();
    expect(Save.get().settings.fullscreen).toBe(false);
    expect(scene.scale.startFullscreen).not.toHaveBeenCalled();
  });

  it('without the Fullscreen API two taps save false then true and never start', () => {
    Save.setFullscreen(true);
    const scene = makeScene(false, false);
    scene.toggleFullscreenSetting();
    expect(Save.get().settings.fullscreen).toBe(false);
    scene.toggleFullscreenSetting();
    expect(Save.get().settings.fullscreen).toBe(true);
    expect(scene.scale.startFullscreen).not.toHaveBeenCalled();
  });
});
