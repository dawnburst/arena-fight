import { beforeEach, describe, expect, it, vi } from 'vitest';

// AF-0232: these specs exercise the supported path; happy-dom has no fullscreen API.
Object.defineProperty(document, 'fullscreenEnabled', { value: true, configurable: true });

import GameScene from '../src/scenes/GameScene.js';

const { toggleFullscreen } = vi.hoisted(() => ({ toggleFullscreen: vi.fn() }));
vi.mock('phaser', () => {
  class Scene {}
  const stub = { Scene, Math: {}, Display: {}, Utils: {}, Input: { Keyboard: {} } };
  return { default: stub, ...stub };
});
vi.mock('../src/audio.js', () => ({
  enterBossMusic: () => {},
  exitBossMusic: () => {},
  playSfx: () => {},
  preloadMusic: () => {},
  preloadSfx: () => {},
  syncMusic: () => {},
}));
vi.mock('../src/skins.js', () => ({ DEFAULT_SKIN_ID: 'default', getSkin: () => null }));
vi.mock('../src/viewport.js', async (importOriginal) => ({
  ...(await importOriginal()),
  toggleFullscreen,
}));

const P = GameScene.prototype;
const key = (props, repeat = false) => ({ preventDefault: vi.fn(), repeat, ...props });

// AF-0175: a held F must toggle fullscreen once, not on every key repeat.
describe('onKeyDown F key repeat (AF-0175)', () => {
  let scene;
  beforeEach(() => {
    toggleFullscreen.mockClear();
    scene = {
      tutorial: null,
      tutorialAwaitingAck: false,
      paused: false,
      cheatPromptActive: false,
      cheatBuffer: '',
      refreshCheatInput: vi.fn(),
    };
  });

  it.each(['f', 'F'])('%s: toggles once, repeats add nothing, new press toggles again', (k) => {
    P.onKeyDown.call(scene, key({ key: k }));
    expect(toggleFullscreen).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 3; i++) {
      const rep = key({ key: k }, true);
      P.onKeyDown.call(scene, rep);
      expect(rep.preventDefault).toHaveBeenCalled();
    }
    expect(toggleFullscreen).toHaveBeenCalledTimes(1);
    P.onKeyDown.call(scene, key({ key: k }));
    expect(toggleFullscreen).toHaveBeenCalledTimes(2);
  });

  it.each(['f', 'F'])('cheat prompt open: %s goes to the buffer, never toggles', (k) => {
    scene.cheatPromptActive = true;
    P.onKeyDown.call(scene, key({ key: k }));
    P.onKeyDown.call(scene, key({ key: k }, true));
    expect(toggleFullscreen).not.toHaveBeenCalled();
    expect(scene.cheatBuffer).toBe('ff');
  });
});
