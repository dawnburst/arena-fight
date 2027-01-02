import { describe, expect, it, vi } from 'vitest';
import GameScene from '../src/scenes/GameScene.js';

// AF-0288: a Meta keyup resets every key (macOS drops the keyup of keys pressed
// under Cmd). Nothing else does.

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

function keyUp(key) {
  const resetKeys = vi.fn();
  P.onKeyUp.call({ input: { keyboard: { resetKeys } } }, { key });
  return resetKeys;
}

describe('Meta keyup reset (AF-0288)', () => {
  it('calls resetKeys once on a Meta keyup', () => {
    expect(keyUp('Meta')).toHaveBeenCalledTimes(1);
  });

  it.each([
    'Control',
    'Alt',
    'Shift',
    'd',
    'D',
    'ArrowUp',
    'w',
    ' ',
  ])('%s keyup does not reset', (key) => {
    expect(keyUp(key)).not.toHaveBeenCalled();
  });
});

describe('movement keys still drive the player', () => {
  const key = (on) => ({ isDown: on });
  function move(keys, cursors) {
    const body = { setVelocity: vi.fn() };
    const scene = {
      testInput: null,
      touch: null,
      keyAim: false,
      keys: {
        left: key(false),
        leftAlt: key(false),
        right: key(false),
        up: key(false),
        upAlt: key(false),
        down: key(false),
        dash: key(false),
        ...keys,
      },
      cursors: {
        left: key(false),
        right: key(false),
        up: key(false),
        down: key(false),
        ...cursors,
      },
      consumeTestInput: () => false,
      aimAngle: 0,
      runtime: { playerSpeed: 100, dashSpeed: 0 },
      player: { dashEndsAt: 0, sprite: { body } },
    };
    P.handleMovementAndDash.call(scene, 1000);
    return body.setVelocity.mock.calls[0];
  }

  it('W/A/S/D move', () => {
    expect(move({ right: key(true) })).toEqual([100, 0]);
    expect(move({ left: key(true) })).toEqual([-100, 0]);
    expect(move({ down: key(true) })).toEqual([0, 100]);
    expect(move({ up: key(true) })).toEqual([0, -100]);
  });

  it('the arrows move in Mouse mode', () => {
    expect(move({}, { right: key(true) })).toEqual([100, 0]);
    expect(move({}, { up: key(true) })).toEqual([0, -100]);
  });
});
