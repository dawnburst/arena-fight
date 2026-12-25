import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import IntroScene from '../src/scenes/IntroScene.js';

const RESIZE = 'resize';

// Importing real Phaser needs a canvas (absent under happy-dom).
vi.mock('phaser', () => {
  class Scene {}
  const stub = {
    Scene,
    Scenes: { Events: { SHUTDOWN: 'shutdown' } },
    Scale: { Events: { RESIZE: 'resize' } },
    BlendModes: {},
  };
  return { default: stub, ...stub };
});
vi.mock('../src/audio.js', () => ({ preloadMusic: () => {}, syncMusic: () => {} }));
vi.mock('../src/scenes/sceneUtils.js', () => ({
  attachLoadingIndicator: () => {},
  coverBackground: () => {},
}));

// The real IntroScene on a fake Phaser surface: restart() and start() both shut
// the scene down (dropping its timers and input), as the scene plugin does.
function bootIntro() {
  const scene = new IntroScene();
  const gameObject = () => {
    const o = { setOrigin: () => o, setAlpha: () => o, setBlendMode: () => o };
    return o;
  };
  const shutdown = () => {
    vi.clearAllTimers();
    scene.input.removeAllListeners();
    scene.input.keyboard.removeAllListeners();
    scene.events.emit('shutdown');
  };
  scene.events = new EventEmitter();
  scene.input = Object.assign(new EventEmitter(), { keyboard: new EventEmitter() });
  scene.scale = Object.assign(new EventEmitter(), {
    width: 800,
    height: 600,
    isFullscreen: false,
    startFullscreen: vi.fn(),
  });
  scene.add = { rectangle: gameObject, text: gameObject };
  scene.tweens = { add: () => {} };
  scene.game = { renderer: null };
  scene.cameras = { main: { fadeOut: () => {} } };
  scene.time = { delayedCall: (ms, fn) => setTimeout(fn, ms) };
  scene.scene = {
    start: vi.fn(() => shutdown()),
    restart: vi.fn(() => {
      shutdown();
      scene.create();
    }),
  };
  scene.create();
  return scene;
}

// AF-0197: the RESIZE caused by entering fullscreen must not restart the intro
// and cancel the pending switch to the menu.
describe('IntroScene resize after the first input (AF-0197)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  it.each([
    ['startMenu()', (s) => s.startMenu()],
    ['pointerdown', (s) => s.input.emit('pointerdown')],
    ['Enter', (s) => s.input.keyboard.emit('keydown-ENTER')],
  ])('%s then RESIZE within 260 ms still reaches the menu', (_name, firstInput) => {
    const scene = bootIntro();
    firstInput(scene);
    vi.advanceTimersByTime(200);
    scene.scale.emit(RESIZE);
    vi.advanceTimersByTime(60);
    expect(scene.scene.restart).not.toHaveBeenCalled();
    expect(scene.scene.start).toHaveBeenCalledTimes(1);
    expect(scene.scene.start).toHaveBeenCalledWith('MainMenuScene');
    expect(scene.scale.listenerCount(RESIZE)).toBe(0);
  });

  it('still relays out on a resize before any input, without stacking listeners', () => {
    const scene = bootIntro();
    scene.scale.emit(RESIZE);
    scene.scale.emit(RESIZE);
    expect(scene.scene.restart).toHaveBeenCalledTimes(2);
    expect(scene.scale.listenerCount(RESIZE)).toBe(1);
    scene.startMenu();
    vi.advanceTimersByTime(260);
    expect(scene.scene.start).toHaveBeenCalledWith('MainMenuScene');
  });

  it('auto-advances after 9.2 s with no input', () => {
    const scene = bootIntro();
    vi.advanceTimersByTime(9200 + 260);
    expect(scene.scene.start).toHaveBeenCalledWith('MainMenuScene');
    expect(scene.scale.listenerCount(RESIZE)).toBe(0);
  });
});
