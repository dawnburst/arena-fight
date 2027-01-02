import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
import { createFlashLimiter, flashFrame, glowAlpha, planFlash } from '../src/lightFlash.js';

// AF-0365: light flashes. The rules are pure, so each is checked here.

const C = CFG.lightFlash;
afterEach(() => vi.restoreAllMocks());

describe('rate limit', () => {
  it('allows at most 3 flashes in any rolling second', () => {
    const lim = createFlashLimiter();
    let granted = 0;
    // a blast every frame for 5 s at 60 Hz
    const grants = [];
    for (let t = 0; t < 5000; t += 1000 / 60) {
      if (lim.tryStart('blast', t)) {
        granted += 1;
        grants.push(t);
      }
    }
    expect(granted).toBeLessThanOrEqual(3 * 5 + 1);
    for (const start of grants) {
      const inWindow = grants.filter((t) => t >= start && t < start + C.windowMs);
      expect(inWindow.length).toBeLessThanOrEqual(C.maxPerSecond);
    }
  });

  it('a burst on one frame grants exactly 3, then frees up after a second', () => {
    const lim = createFlashLimiter();
    const got = Array.from({ length: 10 }, () => lim.tryStart('blast', 100));
    expect(got.filter(Boolean)).toHaveLength(3);
    expect(lim.tryStart('blast', 100 + C.windowMs - 1)).toBe(false);
    expect(lim.tryStart('blast', 100 + C.windowMs)).toBe(true);
  });

  it('shots leave the last slot to a blast, so a held trigger cannot starve it', () => {
    const lim = createFlashLimiter();
    const shots = Array.from({ length: 20 }, (_, i) => lim.tryStart('shot', i * 10));
    expect(shots.filter(Boolean)).toHaveLength(C.shotSlots);
    expect(lim.tryStart('blast', 250)).toBe(true);
    expect(lim.tryStart('blast', 260)).toBe(false);
  });

  it('a shot-rate of 10 per second never shows more than 3 glows per second', () => {
    const lim = createFlashLimiter();
    let n = 0;
    for (let t = 0; t < 10000; t += 100) if (lim.tryStart('shot', t)) n += 1;
    expect(n).toBeLessThanOrEqual(3 * 10);
    expect(n).toBeLessThanOrEqual(C.shotSlots * 10 + C.shotSlots);
  });
});

describe('cap and size', () => {
  it('is local: no glow is wider than maxRadius, even for a huge blast', () => {
    for (const radius of [0, 20, 78, 60, CFG.boss.radius * CFG.explosion.bossScale, 9999]) {
      const plan = planFlash({ kind: 'blast', radius });
      expect(plan.radius).toBeLessThanOrEqual(C.maxRadius);
      expect(plan.radius * 2).toBeLessThan(CFG.arena.width / 2);
    }
    expect(planFlash({ kind: 'shot' }).radius).toBeLessThanOrEqual(C.maxRadius);
  });

  it('is weak: the peak alpha stays low', () => {
    expect(planFlash({ kind: 'shot' }).alpha).toBeLessThanOrEqual(0.4);
    expect(planFlash({ kind: 'blast', radius: 78 }).alpha).toBeLessThanOrEqual(0.4);
  });

  it('has its own pool cap, below the per-second rate times the longest life', () => {
    expect(C.maxGlows).toBeGreaterThan(0);
    expect(C.maxGlows).toBeLessThanOrEqual(6);
    expect(C.maxPerSecond).toBe(3);
  });

  it('fades out by frame age and is over at its life', () => {
    const plan = planFlash({ kind: 'blast', radius: 78 });
    expect(flashFrame(plan, 0).alpha).toBeCloseTo(plan.alpha);
    expect(flashFrame(plan, plan.lifeMs / 2).alpha).toBeLessThan(plan.alpha);
    expect(flashFrame(plan, plan.lifeMs)).toBeNull();
    expect(flashFrame(plan, -1)).toBeNull();
  });
});

describe('quality and reduce effects', () => {
  it('Low quality drops every flash', () => {
    expect(planFlash({ kind: 'shot', low: true })).toBeNull();
    expect(planFlash({ kind: 'blast', radius: 78, low: true })).toBeNull();
  });

  it('reduced drops shots and dims and shortens blasts', () => {
    expect(planFlash({ kind: 'shot', reduced: true })).toBeNull();
    const full = planFlash({ kind: 'blast', radius: 78 });
    const less = planFlash({ kind: 'blast', radius: 78, reduced: true });
    expect(less.alpha).toBeLessThan(full.alpha * 0.5);
    expect(less.lifeMs).toBeLessThan(full.lifeMs);
    expect(less.radius).toBe(full.radius);
  });

  it('Canvas draws it a little weaker', () => {
    expect(glowAlpha(0.3, true)).toBeLessThan(glowAlpha(0.3, false));
  });
});

describe('determinism', () => {
  it('never calls Math.random', () => {
    const spy = vi.spyOn(Math, 'random');
    const lim = createFlashLimiter();
    for (let i = 0; i < 50; i++) {
      lim.tryStart(i % 2 ? 'shot' : 'blast', i * 20);
      planFlash({ kind: 'blast', radius: 40 + i });
      flashFrame(planFlash({ kind: 'shot' }), i);
    }
    expect(spy).not.toHaveBeenCalled();
  });

  it('the source files use no random and no scene-clock deadline', () => {
    const noComments = (text) => text.replace(/^\s*\/\/.*$/gm, '');
    const lib = noComments(readFileSync('src/lightFlash.js', 'utf8'));
    expect(lib).not.toMatch(/Math\.random|Phaser|RND|time\.now/);
    const scene = noComments(readFileSync('src/scenes/GameScene.js', 'utf8'));
    const start = scene.indexOf('initLightFlashes() {');
    const end = scene.indexOf('destroyExplosions() {');
    const block = scene.slice(start, end);
    expect(block).not.toMatch(/Math\.random|Phaser\.Math\.|time\.now|delayedCall|addEvent/);
  });
});
