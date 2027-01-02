import { describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
import TouchControls, { touchScaleFor } from '../src/input/touchControls.js';

// AF-0370: the ZAP (super power) button. It sits above SW in the left column, clear of the
// sticks, DASH, SW, pause and the MENU button on a phone, is part of the pickup clearance,
// is left out where the run has no power, and latches one tap.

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

function make({ w = 1300, h = 600, displayH = 390, ...opts } = {}) {
  const handlers = {};
  const labels = [];
  const scene = {
    handlers,
    labels,
    scale: { width: w, height: h, displaySize: { height: displayH } },
    add: {
      graphics: () => chain(),
      text: (_x, _y, label) => {
        labels.push(label);
        return chain();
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
  return { scene, t: new TouchControls(scene, opts) };
}

const tap = (scene, id, x, y) => scene.handlers.pointerdown({ id, x, y, currentlyOver: [] });
const overlap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r;

describe('ZAP button', () => {
  it('is not built, labelled or tappable without the power (demo, tutorial)', () => {
    const { scene, t } = make({ hasSwitch: true, hasPower: false });
    expect(scene.labels).not.toContain('ZAP');
    tap(scene, 1, t.powerBtn.x, t.powerBtn.y);
    expect(t.consumePower()).toBe(false);
  });

  it('latches one tap', () => {
    const { scene, t } = make({ hasSwitch: true, hasPower: true });
    expect(scene.labels).toContain('ZAP');
    tap(scene, 1, t.powerBtn.x, t.powerBtn.y);
    expect(t.consumePower()).toBe(true);
    expect(t.consumePower()).toBe(false);
    expect(t.leftId).toBe(null); // a button tap never starts a stick
  });

  it('is dropped while paused, and a pause clears a latched tap', () => {
    const { scene, t } = make({ hasSwitch: true, hasPower: true });
    t.setPaused(true);
    tap(scene, 1, t.powerBtn.x, t.powerBtn.y);
    expect(t.consumePower()).toBe(false);
    t.setPaused(false);
    tap(scene, 2, t.powerBtn.x, t.powerBtn.y);
    t.setPaused(true);
    expect(t.consumePower()).toBe(false);
  });

  for (const [label, opts] of [
    ['phone 1300x600', { w: 1300, h: 600, displayH: 390 }],
    ['phone 844x600', { w: 844, h: 600, displayH: 390 }],
    ['desktop-size touch', { w: 800, h: 600, displayH: 600 }],
    ['small phone', { w: 1000, h: 600, displayH: 320 }],
  ]) {
    for (const hasSwitch of [true, false]) {
      it(`stays on screen and clear of every control (${label}, switch ${hasSwitch})`, () => {
        const { t } = make({ ...opts, hasSwitch, hasPower: true });
        const z = t.powerBtn;
        expect(z.x - z.r).toBeGreaterThanOrEqual(0);
        expect(z.y - z.r).toBeGreaterThanOrEqual(0);
        expect(z.y + z.r).toBeLessThanOrEqual(opts.h);
        for (const b of t.buttons) if (b !== z) expect(overlap(z, b), b.label).toBe(false);
        for (const hint of [t.leftHint, t.rightHint]) {
          expect(Math.hypot(z.x - hint.x, z.y - hint.y)).toBeGreaterThan(z.r + t.stickRadius);
        }
        // Clear of the MENU button (8,6,80x38) and the HP / score column above it.
        expect(z.y - z.r).toBeGreaterThanOrEqual(110);
      });
    }
  }

  it('is a pickup-clearance zone like the other buttons', () => {
    const { t } = make({ hasSwitch: true, hasPower: true });
    expect(t.isOccluded(t.powerBtn.x, t.powerBtn.y, 0)).toBe(true);
    expect(t.isOccluded(t.powerBtn.x, t.powerBtn.y - t.powerBtn.r - 3, 6)).toBe(true);
  });

  it('is sized like SW from CFG.touch, at least 24 CSS px', () => {
    const { t } = make({ hasSwitch: true, hasPower: true, displayH: 390 });
    expect(t.powerBtn.r).toBeCloseTo(CFG.touch.powerRadiusCss * touchScaleFor(390), 5);
    expect(t.powerBtn.r * (390 / 600)).toBeGreaterThanOrEqual(24);
  });
});
