import { describe, expect, it } from 'vitest';
import { CFG as GAME_CFG } from '../src/config.js';
import { assistAngle } from '../src/input/aimAssist.js';

// AF-0196: touch-only aim assist. Bends the raw aim toward the enemy with the
// smallest angular gap inside a small cone.
const CFG = { enabled: true, coneDeg: 12, range: 420, strength: 0.6 };
const P = { x: 400, y: 300 };
const rad = (d) => (d * Math.PI) / 180;
const at = (deg, dist, extra = {}) => ({
  x: P.x + Math.cos(rad(deg)) * dist,
  y: P.y + Math.sin(rad(deg)) * dist,
  active: true,
  ...extra,
});

describe('assistAngle', () => {
  it('returns the raw angle with no targets', () => {
    expect(assistAngle(0.3, P, [], CFG)).toBe(0.3);
  });

  it('bends by full strength in the inner half of the cone', () => {
    expect(assistAngle(0, P, [at(5, 200)], CFG)).toBeCloseTo(rad(5 * 0.6), 5);
  });

  it('fades the pull toward the cone edge (8 of 12 deg: 2/3 strength)', () => {
    expect(assistAngle(0, P, [at(8, 200)], CFG)).toBeCloseTo(rad(8 * 0.6 * (2 / 3)), 5);
    expect(assistAngle(0, P, [at(-8, 200)], CFG)).toBeCloseTo(rad(-8 * 0.6 * (2 / 3)), 5);
  });

  it('has no jump at the cone edge', () => {
    expect(Math.abs(assistAngle(0, P, [at(11.9, 200)], CFG))).toBeLessThan(rad(0.2));
  });

  it('ignores mirror-clone decoys (they take no damage)', () => {
    expect(assistAngle(0, P, [at(4, 200, { type: 'decoy' })], CFG)).toBe(0);
    const real = at(6, 200, { type: 'boss' });
    expect(assistAngle(0, P, [at(2, 200, { type: 'decoy' }), real], CFG)).toBeCloseTo(
      rad(6 * 0.6),
      5,
    );
  });

  it('ignores targets outside the cone or beyond range', () => {
    expect(assistAngle(0, P, [at(20, 200)], CFG)).toBe(0);
    expect(assistAngle(0, P, [at(5, 500)], CFG)).toBe(0);
  });

  it('picks the smallest angular gap, not the nearest distance', () => {
    const near = at(10, 60);
    const far = at(-3, 400);
    expect(assistAngle(0, P, [near, far], CFG)).toBeCloseTo(rad(-3 * 0.6), 5);
  });

  it('breaks angular ties by distance', () => {
    const a = at(6, 300);
    const b = at(-6, 100);
    expect(assistAngle(0, P, [a, b], CFG)).toBeCloseTo(rad(-6 * 0.6), 5);
  });

  it('handles wrap-around at +-pi', () => {
    const raw = Math.PI - rad(2);
    const out = assistAngle(raw, P, [at(182, 200)], CFG);
    // The bearing is 4 deg past the raw angle, across the seam.
    expect(Math.cos(out)).toBeLessThan(0);
    const delta = Math.atan2(Math.sin(out - raw), Math.cos(out - raw));
    expect(delta).toBeCloseTo(rad(4 * 0.6), 5);
  });

  it('returns raw when disabled', () => {
    expect(assistAngle(0, P, [at(5, 200)], { ...CFG, enabled: false })).toBe(0);
  });

  it('ignores dead, inactive, invisible and dying enemies', () => {
    const list = [
      at(3, 100, { active: false }),
      at(3, 100, { visible: false }),
      at(3, 100, { dying: true }),
      at(3, 100, { hp: 0 }),
    ];
    expect(assistAngle(0, P, list, CFG)).toBe(0);
  });

  it('ignores targets off the arena when bounds are given', () => {
    const t = at(5, 50, { x: 900, y: 300 });
    expect(assistAngle(0, P, [t], { ...CFG, arenaW: 800, arenaH: 600 })).toBe(0);
  });

  it('ignores a target on top of the player', () => {
    expect(assistAngle(0, P, [{ x: P.x, y: P.y, active: true }], CFG)).toBe(0);
  });
});

describe('CFG.touch.aimAssist', () => {
  it('is light: on, narrow cone, partial strength', () => {
    const a = GAME_CFG.touch.aimAssist;
    expect(a.enabled).toBe(true);
    expect(a.coneDeg).toBeGreaterThan(0);
    expect(a.coneDeg).toBeLessThanOrEqual(20);
    expect(a.range).toBeGreaterThan(0);
    expect(a.strength).toBeGreaterThan(0);
    expect(a.strength).toBeLessThan(1);
  });
});
