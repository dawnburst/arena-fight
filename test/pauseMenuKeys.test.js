import { beforeEach, describe, expect, it, vi } from 'vitest';
import GameScene from '../src/scenes/GameScene.js';

const { justDown } = vi.hoisted(() => ({ justDown: vi.fn() }));
vi.mock('phaser', () => {
  class Scene {}
  const stub = {
    Scene,
    Math: {},
    Display: {},
    Utils: {},
    Input: { Keyboard: { JustDown: justDown } },
  };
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

const P = GameScene.prototype;
const key = (props, repeat = false) => ({ preventDefault: vi.fn(), repeat, ...props });

// AF-0170: the Space that resumes must not stay a pending dash edge, and a held
// Enter must not repeat pause-menu or tutorial-ack actions.
describe('togglePause resume consumes the dash edge (AF-0170)', () => {
  let scene;
  beforeEach(() => {
    justDown.mockClear();
    scene = {
      time: { now: 1000, paused: false },
      physics: { pause: vi.fn(), resume: vi.fn() },
      tweens: { pauseAll: vi.fn(), resumeAll: vi.fn() },
      touch: { setPaused: () => {} },
      keys: { dash: { id: 'dash' } },
      paused: false,
      gameOver: false,
      freezeStartedAt: null,
      shieldActive: false,
      tempMod: null,
      cancelSlowMo: () => {},
      setPauseMenuVisible: vi.fn(),
    };
    for (const m of ['togglePause', 'beginFreeze', 'endFreeze']) scene[m] = P[m];
  });

  it('pausing does not consume it; resuming does, once', () => {
    scene.togglePause();
    expect(justDown).not.toHaveBeenCalled();
    scene.togglePause();
    expect(scene.paused).toBe(false);
    expect(justDown).toHaveBeenCalledTimes(1);
    expect(justDown).toHaveBeenCalledWith(scene.keys.dash);
  });
});

describe('onKeyDown key repeat (AF-0170)', () => {
  let scene;
  beforeEach(() => {
    scene = {
      tutorial: null,
      tutorialAwaitingAck: false,
      paused: false,
      cheatPromptActive: false,
      acknowledgeTutorial: vi.fn(),
      activatePauseSelection: vi.fn(),
      movePauseSelection: vi.fn(),
    };
  });

  it.each(['Enter', ' '])('pause menu: %s activates once, repeats ignored', (k) => {
    scene.paused = true;
    const first = key({ key: k });
    const rep = key({ key: k }, true);
    P.onKeyDown.call(scene, first);
    P.onKeyDown.call(scene, rep);
    P.onKeyDown.call(scene, rep);
    expect(scene.activatePauseSelection).toHaveBeenCalledTimes(1);
    expect(rep.preventDefault).toHaveBeenCalled();
  });

  it('pause menu: arrows still move on repeat', () => {
    scene.paused = true;
    P.onKeyDown.call(scene, key({ key: 'ArrowDown' }, true));
    expect(scene.movePauseSelection).toHaveBeenCalledWith(1);
  });

  it.each(['Enter', ' '])('tutorial: %s acks once, repeats ignored', (k) => {
    scene.tutorial = {};
    scene.tutorialAwaitingAck = true;
    const rep = key({ key: k }, true);
    P.onKeyDown.call(scene, key({ key: k }));
    P.onKeyDown.call(scene, rep);
    expect(scene.acknowledgeTutorial).toHaveBeenCalledTimes(1);
    expect(rep.preventDefault).toHaveBeenCalled();
  });
});

// AF-0211: Ctrl/Cmd/Alt + a menu key belongs to the browser, not the pause menu.
describe('pause menu ignores command modifiers (AF-0211)', () => {
  const KEYS = ['s', 'S', 'ArrowDown', 'w', 'ArrowUp', 'z', 'Enter', ' '];
  const ACTIVATE = ['Enter', ' '];
  let scene;
  beforeEach(() => {
    scene = {
      tutorial: null,
      paused: true,
      cheatPromptActive: false,
      pauseIndex: 0, // RESUME
      activatePauseSelection: vi.fn(),
      movePauseSelection: vi.fn((delta) => {
        scene.pauseIndex += delta;
      }),
    };
  });

  const cases = ['ctrlKey', 'metaKey', 'altKey'].flatMap((m) => KEYS.map((k) => [m, k]));

  it.each(cases)('%s + %j is left to the browser', (modifier, k) => {
    const event = key({ key: k, [modifier]: true });
    P.onKeyDown.call(scene, event);
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(scene.movePauseSelection).not.toHaveBeenCalled();
    expect(scene.activatePauseSelection).not.toHaveBeenCalled();
    expect(scene.pauseIndex).toBe(0);
  });

  it.each(
    KEYS.flatMap((k) => [[{ key: k }], [{ key: k, shiftKey: true }]]),
  )('%j still acts', (props) => {
    const event = key(props);
    P.onKeyDown.call(scene, event);
    expect(event.preventDefault).toHaveBeenCalled();
    const activates = ACTIVATE.includes(props.key);
    expect(scene.activatePauseSelection).toHaveBeenCalledTimes(activates ? 1 : 0);
    expect(scene.movePauseSelection).toHaveBeenCalledTimes(activates ? 0 : 1);
  });
});
