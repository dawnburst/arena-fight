import { describe, expect, it, vi } from 'vitest';
import TouchControls from '../src/input/touchControls.js';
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

// Touch: the real latches, listeners in registration order (controls first,
// then the scene), and the real dash path.
function makeTouchScene() {
  const touch = Object.assign(Object.create(TouchControls.prototype), {
    dashBtn: { x: 100, y: 100, r: 36 },
    switchBtn: { x: 300, y: 100, r: 30 },
    pauseBtn: { x: 500, y: 100, r: 24 },
    pressed: new Map(),
    paused: false,
    leftId: null,
    rightId: null,
    dashLatched: false,
    switchLatched: false,
    pauseLatched: false,
  });
  touch.buttons = [touch.dashBtn, touch.switchBtn, touch.pauseBtn];
  const s = Object.assign(makeScene(false), {
    tutorial: true,
    touchMode: true,
    touch,
    aimAngle: 0,
    lastMoveDir: { x: 1, y: 0 },
    runtime: { dashCooldownMs: 1000, dashSpeed: 600, playerSpeed: 200 },
    player: {
      sprite: { body: { setVelocity: vi.fn() } },
      dashEndsAt: 0,
      dashReadyAt: 0,
      dashDir: { x: 0, y: 0 },
    },
    tweens: { add: vi.fn() },
    tutorialDashed: false,
    consumeTestInput: () => false,
    acknowledgeTutorial: P.acknowledgeTutorial,
    tryDash: P.tryDash,
  });
  const tap = (btn) => {
    const pointer = { id: 1, x: btn.x, y: btn.y };
    touch.handleDown(pointer);
    P.onPointerDown.call(s);
    touch.handleUp(pointer);
  };
  const frame = () => P.handleMovementAndDash.call(s, 5000);
  return { s, touch, tap, frame };
}

describe('acknowledgeTutorial touch buttons', () => {
  it('does not dash on the DASH tap that dismisses the panel', () => {
    const { s, touch, tap, frame } = makeTouchScene();
    tap(touch.dashBtn);
    frame();
    expect(s.tutorialFrozen).toBe(false);
    expect(s.hideTutorialPanel).toHaveBeenCalled();
    expect(s.player.sprite.body.setVelocity).toHaveBeenLastCalledWith(0, 0);
    expect(s.player.dashReadyAt).toBe(0);
    expect(s.tutorialDashed).toBe(false);
  });

  it('dashes on a second DASH tap', () => {
    const { s, touch, tap, frame } = makeTouchScene();
    tap(touch.dashBtn);
    frame();
    tap(touch.dashBtn);
    frame();
    expect(s.player.sprite.body.setVelocity).toHaveBeenLastCalledWith(600, 0);
    expect(s.player.dashReadyAt).toBe(6000);
    expect(s.tutorialDashed).toBe(true);
  });

  it('drops a weapon-switch tap made while the panel is up', () => {
    const { touch, tap } = makeTouchScene();
    tap(touch.switchBtn);
    expect(touch.consumeSwitch()).toBe(false);
  });

  it('leaves the pause latch for the next frame', () => {
    const { touch, tap } = makeTouchScene();
    tap(touch.pauseBtn);
    expect(touch.consumePause()).toBe(true);
  });
});
