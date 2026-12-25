import { describe, expect, it } from 'vitest';
import { CFG } from '../src/config.js';
import TouchControls from '../src/input/touchControls.js';

// AF-0194: floating twin sticks. Left half moves, right half aims, the base is
// where the thumb lands, and it follows the thumb when dragged past the radius.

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

function makeScene(w = 800, h = 600, displayH = h) {
  const handlers = {};
  return {
    handlers,
    scale: { width: w, height: h, displaySize: { height: displayH } },
    add: { graphics: chain, text: chain },
    input: {
      addPointer: () => {},
      on: (ev, fn) => {
        handlers[ev] = fn;
      },
      off: () => {},
    },
  };
}

const down = (s, id, x, y, over = []) => s.handlers.pointerdown({ id, x, y, currentlyOver: over });
const move = (s, id, x, y) => s.handlers.pointermove({ id, x, y });
const up = (s, id) => s.handlers.pointerup({ id, x: 0, y: 0 });

function make(opts = {}) {
  const scene = makeScene(opts.w, opts.h, opts.displayH);
  const t = new TouchControls(scene, { hasSwitch: true });
  return { scene, t };
}

describe('floating sticks', () => {
  it('puts the move base at the touch-down point and measures from it', () => {
    const { scene, t } = make();
    down(scene, 1, 200, 100); // top of the left half, nowhere near a corner
    expect(t.leftBase).toEqual({ x: 200, y: 100 });
    expect(t.getMove()).toEqual({ x: 0, y: 0 }); // no movement yet
    move(scene, 1, 200 + 30, 100);
    expect(t.getMove()).toEqual({ x: 1, y: 0 });
  });

  it('puts the aim base at the touch-down point and aims from it', () => {
    const { scene, t } = make();
    down(scene, 2, 600, 80); // top of the right half
    expect(t.rightBase).toEqual({ x: 600, y: 80 });
    expect(t.getAim()).toBeNull(); // no drift, no aim
    expect(t.isFiring()).toBe(true);
    move(scene, 2, 600 + 40, 80);
    expect(t.getAim()).toBeCloseTo(0, 5);
    move(scene, 2, 600, 80 + 40);
    expect(t.getAim()).toBeCloseTo(Math.PI / 2, 5);
  });

  it('applies a deadzone around the base', () => {
    const { scene, t } = make();
    const dz = CFG.touch.deadzone * t.stickRadius;
    down(scene, 1, 200, 300);
    move(scene, 1, 200 + dz * 0.5, 300);
    expect(t.getMove()).toEqual({ x: 0, y: 0 });
    move(scene, 1, 200 + dz * 2, 300);
    expect(t.getMove().x).toBe(1);
  });

  it('drags the base along when the thumb passes the radius', () => {
    const { scene, t } = make();
    const R = t.stickRadius;
    down(scene, 1, 200, 300);
    move(scene, 1, 200 + R * 3, 300);
    expect(t.leftBase.x).toBeGreaterThan(200 + R); // base moved after the thumb
    expect(t.leftBase.x).toBeLessThan(200 + R * 3);
    expect(t.leftBase.y).toBe(300);
    expect(t.getMove()).toEqual({ x: 1, y: 0 });
    // Reversing takes effect after a short step back, not a full radius.
    move(scene, 1, 200 + R * 3 - R * 0.9, 300);
    expect(t.getMove().x).toBe(-1);
  });

  it('keeps the base fixed when drag-follow is off', () => {
    const prev = CFG.touch.dragFollow;
    CFG.touch.dragFollow = false;
    try {
      const { scene, t } = make();
      down(scene, 1, 200, 300);
      move(scene, 1, 200 + t.stickRadius * 3, 300);
      expect(t.leftBase.x).toBe(200);
    } finally {
      CFG.touch.dragFollow = prev;
    }
  });

  it('release clears both sticks', () => {
    const { scene, t } = make();
    down(scene, 1, 200, 300);
    down(scene, 2, 600, 300);
    move(scene, 1, 240, 300);
    move(scene, 2, 640, 300);
    up(scene, 1);
    up(scene, 2);
    expect(t.getMove()).toEqual({ x: 0, y: 0 });
    expect(t.getAim()).toBeNull();
    expect(t.isFiring()).toBe(false);
    expect(t.leftId).toBeNull();
    expect(t.rightId).toBeNull();
  });

  it('a button tap starts no stick', () => {
    const { scene, t } = make();
    down(scene, 1, t.dashBtn.x, t.dashBtn.y);
    expect(t.consumeDash()).toBe(true);
    expect(t.rightId).toBeNull();
    expect(t.isFiring()).toBe(false);
    down(scene, 2, t.switchBtn.x, t.switchBtn.y);
    expect(t.consumeSwitch()).toBe(true);
    expect(t.leftId).toBeNull();
  });

  it('a stick drag over a button presses nothing', () => {
    const { scene, t } = make();
    down(scene, 2, 600, 300);
    move(scene, 2, t.dashBtn.x, t.dashBtn.y);
    expect(t.consumeDash()).toBe(false);
    move(scene, 2, t.pauseBtn.x, t.pauseBtn.y);
    expect(t.consumePause()).toBe(false);
    expect(t.rightId).toBe(2);
  });

  it('supports move + aim + DASH at once', () => {
    const { scene, t } = make();
    down(scene, 1, 150, 400);
    down(scene, 2, 650, 300);
    down(scene, 3, t.dashBtn.x, t.dashBtn.y);
    move(scene, 1, 150, 440);
    move(scene, 2, 650 + 50, 300);
    expect(t.getMove()).toEqual({ x: 0, y: 1 });
    expect(t.getAim()).toBeCloseTo(0, 5);
    expect(t.isFiring()).toBe(true);
    expect(t.consumeDash()).toBe(true);
  });

  it('pause drops the sticks and new touches while paused start none', () => {
    const { scene, t } = make();
    down(scene, 1, 150, 400);
    down(scene, 2, 650, 300);
    t.setPaused(true);
    expect(t.getMove()).toEqual({ x: 0, y: 0 });
    expect(t.isFiring()).toBe(false);
    down(scene, 3, 150, 400);
    expect(t.leftId).toBeNull();
  });

  it('ignores touches over depth>=1500 UI buttons', () => {
    const { scene, t } = make();
    down(scene, 1, 40, 25, [{ input: {}, depth: 1500 }]);
    expect(t.leftId).toBeNull();
  });
});

describe('sizing and clearance', () => {
  it('stick radius is at least 55 CSS px on a 390x844 landscape phone', () => {
    // Landscape: window 844x390, FIT canvas 390 CSS px high for a 600-high world.
    const displayH = 390;
    const { t } = make({ w: 1300, h: 600, displayH });
    expect(t.stickRadius * (displayH / 600)).toBeGreaterThanOrEqual(55);
    expect(t.touchScale).toBeGreaterThan(1);
  });

  it('buttons are at least 24 CSS px in radius on that phone', () => {
    const { t } = make({ w: 1300, h: 600, displayH: 390 });
    for (const b of t.buttons) expect(b.r * (390 / 600)).toBeGreaterThanOrEqual(24);
  });

  it('keeps the controls on screen', () => {
    const { t } = make({ w: 1300, h: 600, displayH: 390 });
    for (const b of t.buttons) {
      expect(b.x - b.r).toBeGreaterThanOrEqual(0);
      expect(b.x + b.r).toBeLessThanOrEqual(1300);
      expect(b.y - b.r).toBeGreaterThanOrEqual(0);
      expect(b.y + b.r).toBeLessThanOrEqual(600);
    }
    for (const hint of [t.leftHint, t.rightHint]) {
      expect(hint.y + t.stickRadius).toBeLessThanOrEqual(600);
      expect(hint.x - t.stickRadius).toBeGreaterThanOrEqual(0);
      expect(hint.x + t.stickRadius).toBeLessThanOrEqual(1300);
    }
  });

  it('isOccluded covers the rest-hint zones, the buttons and the MENU rect', () => {
    const { t } = make({ w: 1300, h: 600, displayH: 390 });
    expect(t.isOccluded(t.leftHint.x, t.leftHint.y, 0)).toBe(true);
    expect(t.isOccluded(t.rightHint.x, t.rightHint.y, 0)).toBe(true);
    for (const b of t.buttons) expect(t.isOccluded(b.x, b.y, 0)).toBe(true);
    expect(t.isOccluded(40, 25, 0)).toBe(true);
    expect(t.isOccluded(650, 300, 20)).toBe(false);
  });

  it('reads live positions after layout()', () => {
    const { t } = make({ w: 1300, h: 600 });
    const before = { ...t.rightHint };
    t.scene.scale.width = 1000;
    t.layout();
    expect(t.rightHint.x).toBeLessThan(before.x);
    expect(t.isOccluded(t.rightHint.x, t.rightHint.y, 0)).toBe(true);
  });
});
