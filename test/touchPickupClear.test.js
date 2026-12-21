import { describe, expect, it } from 'vitest';
import TouchControls from '../src/input/touchControls.js';

function chain() {
  const obj = {};
  for (const m of ['setDepth', 'setScrollFactor', 'setAlpha', 'setOrigin', 'setPosition']) {
    obj[m] = () => obj;
  }
  for (const m of ['clear', 'fillStyle', 'fillCircle', 'lineStyle', 'strokeCircle', 'destroy']) {
    obj[m] = () => {};
  }
  return obj;
}

function makeTouch(w = 1298, h = 600) {
  const scene = {
    scale: { width: w, height: h },
    add: { graphics: () => chain(), text: () => chain() },
    input: { addPointer: () => {}, on: () => {}, off: () => {} },
  };
  return new TouchControls(scene, { hasSwitch: true });
}

describe('TouchControls.isOccluded / clearSpot', () => {
  it('flags points under the rest hints, buttons and the MENU rect', () => {
    const t = makeTouch();
    const R = t.stickRadius;
    expect(t.isOccluded(t.leftHint.x, t.leftHint.y, 0)).toBe(true);
    expect(t.isOccluded(t.rightHint.x, t.rightHint.y, 0)).toBe(true);
    expect(t.isOccluded(t.dashBtn.x, t.dashBtn.y, 0)).toBe(true);
    expect(t.isOccluded(t.switchBtn.x, t.switchBtn.y, 0)).toBe(true);
    expect(t.isOccluded(t.pauseBtn.x, t.pauseBtn.y, 0)).toBe(true);
    expect(t.isOccluded(40, 25, 0)).toBe(true); // MENU
    expect(t.isOccluded(t.leftHint.x + R + 20, t.leftHint.y, 20)).toBe(true); // within margin
    expect(t.isOccluded(650, 300, 20)).toBe(false);
  });

  it('reads live positions after layout()', () => {
    const t = makeTouch(1298, 600);
    expect(t.isOccluded(t.leftHint.x, t.leftHint.y, 0)).toBe(true);
    t.scene.scale.width = 1024;
    t.scene.scale.height = 768;
    t.layout();
    expect(t.isOccluded(t.leftHint.x, 600 - 60, 0)).toBe(false);
    expect(t.leftHint.y).toBeGreaterThan(600);
    expect(t.isOccluded(t.leftHint.x, t.leftHint.y, 0)).toBe(true);
    expect(t.isOccluded(t.rightHint.x, t.rightHint.y, 0)).toBe(true);
    expect(t.rightHint.x).toBeLessThan(1024);
  });

  it('rerolls at most 8 times and keeps the last point when all are occluded', () => {
    const t = makeTouch();
    let calls = 0;
    const roll = () => {
      calls++;
      return { x: t.leftHint.x, y: t.leftHint.y };
    };
    const p = t.clearSpot({ x: t.leftHint.x, y: t.leftHint.y }, roll, 20);
    expect(calls).toBe(8);
    expect(p).toEqual({ x: t.leftHint.x, y: t.leftHint.y });
  });

  it('never rerolls a clear first point and stops at the first clear reroll', () => {
    const t = makeTouch();
    let calls = 0;
    const first = t.clearSpot(
      { x: 650, y: 300 },
      () => {
        calls++;
        return { x: 0, y: 0 };
      },
      20,
    );
    expect(first).toEqual({ x: 650, y: 300 });
    expect(calls).toBe(0);
    const seq = [
      { x: t.leftHint.x, y: t.leftHint.y },
      { x: 700, y: 200 },
    ];
    const p = t.clearSpot({ x: t.leftHint.x, y: t.leftHint.y }, () => seq.shift(), 20);
    expect(p).toEqual({ x: 700, y: 200 });
  });
});
