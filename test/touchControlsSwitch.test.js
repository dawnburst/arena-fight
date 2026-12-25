import { describe, expect, it, vi } from 'vitest';
import TouchControls from '../src/input/touchControls.js';

function chain(log) {
  const obj = {};
  for (const m of ['setDepth', 'setScrollFactor', 'setAlpha', 'setOrigin', 'setPosition']) {
    obj[m] = () => obj;
  }
  obj.clear = () => {};
  obj.fillStyle = () => {};
  obj.fillCircle = (x, y) => log.circles.push([x, y]);
  obj.lineStyle = () => {};
  obj.strokeCircle = () => {};
  obj.destroy = () => {};
  return obj;
}

function makeScene() {
  const handlers = {};
  const log = { circles: [], labels: [] };
  return {
    handlers,
    log,
    scale: { width: 800, height: 600 },
    add: {
      graphics: () => chain(log),
      text: (_x, _y, label) => {
        log.labels.push(label);
        return chain(log);
      },
    },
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

describe('TouchControls SW button', () => {
  it('is not drawn, labelled or tappable with a one-weapon loadout', () => {
    const scene = makeScene();
    const touch = new TouchControls(scene, { hasSwitch: false });
    expect(scene.log.labels).not.toContain('SW');
    expect(scene.log.labels).toEqual(['DASH', '||']);
    expect(
      scene.log.circles.some(([x, y]) => x === touch.switchBtn.x && y === touch.switchBtn.y),
    ).toBe(false);

    tap(scene, 1, touch.switchBtn.x, touch.switchBtn.y);
    expect(touch.consumeSwitch()).toBe(false);
    expect(touch.leftId).toBe(1);
  });

  it('keeps DASH and pause where they are without SW', () => {
    const withSw = new TouchControls(makeScene(), { hasSwitch: true });
    const without = new TouchControls(makeScene(), { hasSwitch: false });
    expect(without.dashBtn).toEqual(withSw.dashBtn);
    expect(without.pauseBtn).toEqual(withSw.pauseBtn);
  });

  it('is drawn, labelled and switches once with two weapons', () => {
    const scene = makeScene();
    const touch = new TouchControls(scene, { hasSwitch: true });
    expect(scene.log.labels).toContain('SW');
    expect(
      scene.log.circles.some(([x, y]) => x === touch.switchBtn.x && y === touch.switchBtn.y),
    ).toBe(true);

    tap(scene, 1, touch.switchBtn.x, touch.switchBtn.y);
    expect(touch.consumeSwitch()).toBe(true);
    expect(touch.consumeSwitch()).toBe(false);
    expect(touch.leftId).toBe(null);
  });
});
