import { beforeEach, describe, expect, it, vi } from 'vitest';
import TouchControls from '../src/input/touchControls.js';

function chain() {
  const obj = {};
  for (const m of ['setDepth', 'setScrollFactor', 'setAlpha', 'setOrigin', 'setPosition']) {
    obj[m] = () => obj;
  }
  obj.clear = () => {};
  obj.fillStyle = () => {};
  obj.fillCircle = () => {};
  obj.lineStyle = () => {};
  obj.strokeCircle = () => {};
  obj.destroy = () => {};
  return obj;
}

function makeScene() {
  const handlers = {};
  return {
    handlers,
    scale: { width: 800, height: 600 },
    add: { graphics: chain, text: chain },
    input: {
      addPointer: vi.fn(),
      on: (ev, fn) => {
        handlers[ev] = fn;
      },
      off: () => {},
    },
  };
}

const tap = (scene, id, x, y) => scene.handlers.pointerdown({ id, x, y, currentlyOver: [] });
const release = (scene, id) => scene.handlers.pointerup({ id, x: 0, y: 0 });

describe('TouchControls while paused', () => {
  let scene;
  let touch;
  beforeEach(() => {
    scene = makeScene();
    touch = new TouchControls(scene);
  });

  it('a DASH tap during pause does not dash after resume', () => {
    touch.setPaused(true);
    tap(scene, 1, touch.dashBtn.x, touch.dashBtn.y);
    touch.setPaused(false);
    expect(touch.consumeDash()).toBe(false);
  });

  it('a SW tap during pause does not swap weapons after resume', () => {
    touch.setPaused(true);
    tap(scene, 1, touch.switchBtn.x, touch.switchBtn.y);
    touch.setPaused(false);
    expect(touch.consumeSwitch()).toBe(false);
  });

  it('DASH and SW latched just before pausing do not fire after resume', () => {
    tap(scene, 1, touch.dashBtn.x, touch.dashBtn.y);
    tap(scene, 2, touch.switchBtn.x, touch.switchBtn.y);
    touch.setPaused(true);
    touch.setPaused(false);
    expect(touch.consumeDash()).toBe(false);
    expect(touch.consumeSwitch()).toBe(false);
  });

  it('a stick touch begun during pause does not steer or aim after resume', () => {
    touch.setPaused(true);
    tap(scene, 1, 200, 250);
    tap(scene, 2, 600, 250);
    touch.setPaused(false);
    expect(touch.getMove()).toEqual({ x: 0, y: 0 });
    expect(touch.getAim()).toBeNull();
    expect(touch.isFiring()).toBe(false);
  });

  it('a stick held when pausing is dropped on resume until a new touch', () => {
    tap(scene, 1, 200, 250);
    scene.handlers.pointermove({ id: 1, x: 240, y: 250 });
    expect(touch.getMove().x).not.toBe(0);
    touch.setPaused(true);
    touch.setPaused(false);
    expect(touch.getMove()).toEqual({ x: 0, y: 0 });
    release(scene, 1);
    tap(scene, 3, 200, 250);
    scene.handlers.pointermove({ id: 3, x: 240, y: 250 });
    expect(touch.getMove().x).not.toBe(0);
  });

  it('the pause button still latches while paused so || resumes', () => {
    touch.setPaused(true);
    tap(scene, 1, touch.pauseBtn.x, touch.pauseBtn.y);
    expect(touch.consumePause()).toBe(true);
  });

  it('controls work normally when not paused', () => {
    tap(scene, 1, touch.dashBtn.x, touch.dashBtn.y);
    expect(touch.consumeDash()).toBe(true);
  });
});
