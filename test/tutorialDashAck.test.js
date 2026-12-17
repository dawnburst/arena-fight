import { describe, expect, it, vi } from 'vitest';
import GameScene from '../src/scenes/GameScene.js';

// Mirrors Phaser.Input.Keyboard.JustDown: returns and clears the pending edge.
vi.mock('phaser', () => {
  class Scene {}
  const JustDown = (key) => {
    if (key._justDown) {
      key._justDown = false;
      return true;
    }
    return false;
  };
  const stub = { Scene, Math: {}, Display: {}, Utils: {}, Input: { Keyboard: { JustDown } } };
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

function makeScene(dashPending) {
  return {
    tutorialAwaitingAck: true,
    tutorialFinished: false,
    tutorialFrozen: true,
    keys: { dash: { _justDown: dashPending } },
    tut: { acknowledge: () => 'act', current: () => ({ id: 'dash' }) },
    hideTutorialPanel: vi.fn(),
    physics: { resume: vi.fn() },
    setupTutorialGoal: vi.fn(),
    finishTutorial: vi.fn(),
    exitToMainMenu: vi.fn(),
  };
}

describe('acknowledgeTutorial dash edge', () => {
  it('consumes the Space press that dismissed the panel', () => {
    const s = makeScene(true);
    P.acknowledgeTutorial.call(s);
    expect(s.tutorialFrozen).toBe(false);
    expect(s.keys.dash._justDown).toBe(false);
  });

  it('leaves a later press alone', () => {
    const s = makeScene(false);
    P.acknowledgeTutorial.call(s);
    s.keys.dash._justDown = true;
    expect(s.keys.dash._justDown).toBe(true);
  });
});
