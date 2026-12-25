import { afterEach, describe, expect, it, vi } from 'vitest';

// AF-0232: no fullscreen API (every iPhone browser) means no fullscreen request.
vi.mock('phaser', () => ({
  default: { Scale: { NONE: 0, FIT: 3, CENTER_BOTH: 1, Events: {} } },
}));

const {
  fullscreenSupported,
  requestFullscreenIfEnabled,
  applyFullscreenPreference,
  toggleFullscreen,
} = await import('../src/viewport.js');
const { Save } = await import('../src/save.js');
const { settingsHint } = await import('../src/scenes/settingsHint.js');

describe('fullscreenSupported', () => {
  it('is true for the standard or the webkit flag set to true', () => {
    expect(fullscreenSupported({ fullscreenEnabled: true })).toBe(true);
    expect(fullscreenSupported({ webkitFullscreenEnabled: true })).toBe(true);
  });

  it('is false when both are false or missing', () => {
    expect(fullscreenSupported({ fullscreenEnabled: false, webkitFullscreenEnabled: false })).toBe(
      false,
    );
    expect(fullscreenSupported({})).toBe(false);
    expect(fullscreenSupported(null)).toBe(false);
  });

  it('ignores values that are not the boolean true', () => {
    expect(fullscreenSupported({ fullscreenEnabled: 'true', webkitFullscreenEnabled: 1 })).toBe(
      false,
    );
    expect(fullscreenSupported({ fullscreenEnabled: {} })).toBe(false);
  });
});

function fakeScene() {
  return {
    scale: {
      isFullscreen: false,
      fullscreen: { available: true },
      startFullscreen: vi.fn(),
      stopFullscreen: vi.fn(),
    },
  };
}

describe('fullscreen entry points', () => {
  afterEach(() => {
    delete document.fullscreenEnabled;
    localStorage.clear();
  });

  it('do nothing without support, even when the preference is on', () => {
    Object.defineProperty(document, 'fullscreenEnabled', { value: false, configurable: true });
    Save.setFullscreen(true);
    const scene = fakeScene();
    requestFullscreenIfEnabled(scene);
    applyFullscreenPreference(scene, true);
    toggleFullscreen(scene);
    expect(scene.scale.startFullscreen).not.toHaveBeenCalled();
  });

  it('still enter fullscreen with support', () => {
    Object.defineProperty(document, 'fullscreenEnabled', { value: true, configurable: true });
    Save.setFullscreen(true);
    const scene = fakeScene();
    requestFullscreenIfEnabled(scene);
    expect(scene.scale.startFullscreen).toHaveBeenCalledTimes(1);
    toggleFullscreen(scene);
    expect(scene.scale.startFullscreen).toHaveBeenCalledTimes(2);
  });
});

describe('settingsHint', () => {
  it('drops the F fullscreen part when unsupported', () => {
    expect(settingsHint(false, false)).not.toContain('fullscreen');
    expect(settingsHint(false, false)).toContain('T touch  •  B / Esc back');
    expect(settingsHint(false, true)).toContain('F fullscreen');
    expect(settingsHint(false)).toContain('F fullscreen');
  });
});
