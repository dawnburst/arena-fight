import { describe, expect, it, vi } from 'vitest';
import GameScene from '../src/scenes/GameScene.js';

vi.mock('phaser', () => {
  class Scene {}
  const stub = {
    Scene,
    Math: {},
    Display: {},
    Utils: {},
    Input: { Keyboard: { JustDown: () => false } },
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

// AF-0135: tweens follow the game clock through pause and the cheat prompt.
// The tween manager double tracks a `paused` flag like Phaser's TweenManager.
function makeScene() {
  const view = () => ({ setVisible: () => {} });
  const tweens = {
    paused: false,
    pauseAll: vi.fn(() => {
      tweens.paused = true;
    }),
    resumeAll: vi.fn(() => {
      tweens.paused = false;
    }),
  };
  const scene = {
    time: { now: 1000, paused: false },
    physics: { pause: vi.fn(), resume: vi.fn() },
    tweens,
    touch: { setPaused: () => {} },
    keys: { dash: {} },
    paused: false,
    gameOver: false,
    cheatPromptActive: false,
    preCheatPaused: false,
    freezeStartedAt: null,
    cheatBg: view(),
    cheatTitle: view(),
    cheatInput: view(),
    cheatHint: view(),
    cancelSlowMo: () => {},
    setPauseMenuVisible: vi.fn(),
    refreshCheatInput: () => {},
    shieldActive: false,
    tempMod: null,
  };
  for (const m of ['togglePause', 'openCheat', 'closeCheat', 'beginFreeze', 'endFreeze']) {
    scene[m] = P[m];
  }
  return scene;
}

describe('pause and cheat prompt freeze tweens', () => {
  it('cheat prompt from live play pauses tweens on open and resumes on close', () => {
    const s = makeScene();
    s.openCheat();
    expect(s.tweens.pauseAll).toHaveBeenCalledTimes(1);
    expect(s.tweens.paused).toBe(true);
    s.closeCheat();
    expect(s.tweens.resumeAll).toHaveBeenCalledTimes(1);
    expect(s.tweens.paused).toBe(false);
  });

  it('cheat prompt opened from pause leaves tweens paused after close', () => {
    const s = makeScene();
    s.togglePause();
    expect(s.tweens.pauseAll).toHaveBeenCalledTimes(1);
    s.openCheat();
    s.closeCheat();
    expect(s.tweens.pauseAll).toHaveBeenCalledTimes(1);
    expect(s.tweens.resumeAll).not.toHaveBeenCalled();
    expect(s.tweens.paused).toBe(true);
    expect(s.time.paused).toBe(true);
  });

  it('resuming from pause resumes tweens', () => {
    const s = makeScene();
    s.togglePause();
    s.togglePause();
    expect(s.tweens.resumeAll).toHaveBeenCalledTimes(1);
    expect(s.tweens.paused).toBe(false);
    expect(s.time.paused).toBe(false);
  });
});

// AF-0172: no pause once the run is over or leaving (death delay).
describe('togglePause after the run ends', () => {
  for (const flag of ['gameOver', 'leaving']) {
    it(`ignores togglePause when ${flag} is set`, () => {
      const s = makeScene();
      s[flag] = true;
      s.togglePause();
      expect(s.paused).toBeFalsy();
      expect(s.time.paused).toBe(false);
      expect(s.tweens.pauseAll).not.toHaveBeenCalled();
    });
  }
});
