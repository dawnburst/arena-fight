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

function makeScene() {
  return {
    pauseView: 'menu',
    pauseIndex: 0,
    pauseButtons: [{}, {}, {}, {}],
    refreshPauseMenu: vi.fn(),
    togglePauseMusic: vi.fn(),
    togglePauseSfx: vi.fn(),
    closePauseSettings: vi.fn(),
    openPauseSettings: P.openPauseSettings,
    movePauseSelection: P.movePauseSelection,
    activatePauseSelection: P.activatePauseSelection,
  };
}

describe('pause SETTINGS opened by keyboard', () => {
  it('starts on MUSIC, so the next Enter toggles it', () => {
    const s = makeScene();
    s.activatePauseButton = () => s.openPauseSettings();
    s.movePauseSelection(1);
    s.movePauseSelection(1);
    s.activatePauseSelection(); // row 2 = SETTINGS
    expect(s.pauseView).toBe('settings');
    s.activatePauseSelection();
    expect(s.togglePauseMusic).toHaveBeenCalledTimes(1);
    expect(s.closePauseSettings).not.toHaveBeenCalled();
  });

  it('down twice then Enter still lands on BACK', () => {
    const s = makeScene();
    s.openPauseSettings();
    s.movePauseSelection(1);
    s.movePauseSelection(1);
    s.activatePauseSelection();
    expect(s.closePauseSettings).toHaveBeenCalledTimes(1);
  });
});
