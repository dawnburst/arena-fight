import { describe, expect, it, vi } from 'vitest';
import GameScene from '../src/scenes/GameScene.js';

vi.mock('phaser', () => {
  class Scene {}
  const wrap = (v, lo, hi) => ((((v - lo) % (hi - lo)) + (hi - lo)) % (hi - lo)) + lo;
  const stub = { Scene, Math: { Wrap: wrap }, Display: {}, Utils: {} };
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

function makeScene(over = {}) {
  return {
    paused: true,
    cheatPromptActive: false,
    pauseView: 'menu',
    pauseIndex: 1,
    pauseButtons: [{}, {}, {}, {}],
    movePauseSelection: vi.fn(),
    activatePauseSelection: vi.fn(),
    ...over,
  };
}
const key = (k) => ({ key: k, preventDefault: vi.fn() });

describe('pause menu: Z is up (AZERTY)', () => {
  it.each(['z', 'Z'])('%s moves the selection up and prevents default', (k) => {
    const s = makeScene();
    const e = key(k);
    P.onKeyDown.call(s, e);
    expect(s.movePauseSelection).toHaveBeenCalledWith(-1);
    expect(e.preventDefault).toHaveBeenCalled();
  });

  it('works in the settings view too', () => {
    const s = makeScene({ pauseView: 'settings' });
    P.onKeyDown.call(s, key('z'));
    expect(s.movePauseSelection).toHaveBeenCalledWith(-1);
  });

  it('keeps the existing up/down keys', () => {
    const cases = [
      ['ArrowUp', -1],
      ['w', -1],
      ['W', -1],
      ['ArrowDown', 1],
      ['s', 1],
      ['S', 1],
    ];
    for (const [k, d] of cases) {
      const s = makeScene();
      P.onKeyDown.call(s, key(k));
      expect(s.movePauseSelection).toHaveBeenCalledWith(d);
    }
  });

  it('does not touch the pause selection when not paused', () => {
    const s = makeScene({ paused: false });
    P.onKeyDown.call(s, key('z'));
    expect(s.movePauseSelection).not.toHaveBeenCalled();
  });

  it('does not move the pause selection while the cheat prompt is open', () => {
    const s = makeScene({ cheatPromptActive: true, cheatBuffer: '', refreshCheatText: vi.fn() });
    try {
      P.onKeyDown.call(s, key('z'));
    } catch {
      // the cheat buffer path may need more stubs; only the pause selection matters here
    }
    expect(s.movePauseSelection).not.toHaveBeenCalled();
  });
});
