import { describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
import {
  cameraFlash,
  cameraShake,
  reduceOverride,
  shakeIntensity,
  slowMoAllowed,
} from '../src/fx.js';

// AF-0237: every camera shake, flash and the boss slow-mo go through src/fx.js so
// the Reduce effects setting covers them all.

describe('shake', () => {
  it('is untouched when effects are full', () => {
    expect(shakeIntensity(0.006, false)).toBe(0.006);
    const cam = { shake: vi.fn() };
    cameraShake(cam, 250, 0.006, false);
    expect(cam.shake).toHaveBeenCalledWith(250, 0.006);
  });
  it('is scaled to 0 when reduced, and the camera never shakes', () => {
    expect(shakeIntensity(0.01, true)).toBe(0);
    const cam = { shake: vi.fn() };
    cameraShake(cam, 300, 0.01, true);
    expect(cam.shake).not.toHaveBeenCalled();
  });
});

// Models Phaser 3.90's Flash effect and the frame order: the camera updates its effects
// (UPDATE event) before the scene, rendering reads `alpha`, start() copies it to _alpha,
// effectComplete() sets alpha = _alpha and emits FLASH_COMPLETE.
function fakeCamera() {
  const listeners = [];
  const effect = {
    alpha: 1,
    _alpha: 0,
    isRunning: false,
    duration: 0,
    _elapsed: 0,
    update(delta) {
      if (!this.isRunning) return;
      this._elapsed += delta;
      const progress = Math.min(1, this._elapsed / this.duration);
      if (this._elapsed < this.duration) this.alpha = this._alpha * (1 - progress);
      else {
        this.isRunning = false;
        this.alpha = this._alpha;
        for (const fn of listeners.splice(0)) fn();
      }
    },
  };
  const camera = {
    flashEffect: effect,
    flash(duration) {
      if (effect.isRunning) return camera;
      effect.isRunning = true;
      effect.duration = duration;
      effect._elapsed = 0;
      effect._alpha = effect.alpha;
      return camera;
    },
    once: (_name, fn) => listeners.push(fn),
  };
  // One game frame: effects update first, then the scene (which may start a flash), then render.
  camera.frame = (delta, sceneStep) => {
    effect.update(delta);
    sceneStep?.();
    return effect.isRunning ? effect.alpha : 0;
  };
  return camera;
}

describe('flash', () => {
  it('is full strength by default', () => {
    const cam = fakeCamera();
    expect(cam.frame(16, () => cameraFlash(cam, 220, [120, 30, 160], false, false))).toBe(1);
  });
  it('reduced: the first rendered frame and every later one stay at or below the dim alpha', () => {
    const cam = fakeCamera();
    const cap = CFG.fx.reduced.flashAlpha;
    const first = cam.frame(16, () => cameraFlash(cam, 220, [120, 30, 160], false, true));
    expect(first).toBeLessThanOrEqual(cap);
    expect(first).toBeGreaterThan(0);
    let last = first;
    for (let i = 0; i < 20; i++) {
      last = cam.frame(16);
      expect(last).toBeLessThanOrEqual(cap);
    }
  });
  it('reduced: is shorter, and leaves no dim state behind when it ends', () => {
    const cam = fakeCamera();
    cam.frame(16, () => cameraFlash(cam, 220, [120, 30, 160], false, true));
    expect(cam.flashEffect.duration).toBeLessThan(220);
    for (let i = 0; i < 30; i++) cam.frame(16);
    expect(cam.flashEffect.isRunning).toBe(false);
    expect(cam.flashEffect.alpha).toBe(1);
    // the next full flash is at full strength
    expect(cam.frame(16, () => cameraFlash(cam, 220, [1, 2, 3], false, false))).toBe(1);
  });
});

describe('slow-mo and the override', () => {
  it('the boss slow-mo is skipped when reduced', () => {
    expect(slowMoAllowed(false)).toBe(true);
    expect(slowMoAllowed(true)).toBe(false);
  });
  it('?reduceEffects=1|0 overrides the setting, anything else does not', () => {
    expect(reduceOverride('?reduceEffects=1')).toBe(true);
    expect(reduceOverride('?e2e=1&reduceEffects=0')).toBe(false);
    expect(reduceOverride('?reduceEffects=maybe')).toBe(null);
    expect(reduceOverride('')).toBe(null);
  });
});
