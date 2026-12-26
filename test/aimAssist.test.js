import { describe, expect, it } from 'vitest';
import { BEFORE, DISTANCES, ERRORS, hitShare } from '../scripts/probe/aimAssistHitShare.mjs';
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

  it('blends enemies on opposite sides: their pulls cancel, nearer-gap one wins slightly', () => {
    // 10 deg left and 10 deg right of the aim: equal pulls cancel, aim stays put.
    expect(assistAngle(0, P, [at(10, 100), at(-10, 400)], CFG)).toBeCloseTo(0, 9);
    // 5 vs -2 deg (both full weight): pulls 3 and -1.2 deg, divided by 2.
    expect(assistAngle(0, P, [at(5, 60), at(-2, 400)], CFG)).toBeCloseTo(
      rad((5 * 0.6 - 2 * 0.6) / 2),
      5,
    );
  });

  it('two enemies on the same side pull no harder than one full pull toward the nearer gap', () => {
    const out = assistAngle(0, P, [at(4, 100), at(8, 300)], CFG);
    expect(out).toBeGreaterThan(rad(4 * 0.6) - 1e-9);
    expect(out).toBeLessThan(rad(8 * 0.6) + 1e-9);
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

describe('CFG.touch.aimAssist (AF-0196 v2: clearly felt, still not a lock-on)', () => {
  const A = GAME_CFG.touch.aimAssist;
  const e = (deg, dist = 300) => at(deg, dist);
  const aimOff = (offDeg) => {
    // thumb `offDeg` away from an enemy at bearing 0; returns the final miss in deg
    const out = assistAngle(rad(-offDeg), P, [e(0)], A);
    return Math.abs(out) / rad(1);
  };

  it('is on with a wide cone, strong pull, partial (never a full snap)', () => {
    expect(A.enabled).toBe(true);
    expect(A.coneDeg).toBe(25);
    expect(A.strength).toBe(0.85);
    expect(A.strength).toBeLessThan(1);
    expect(A.range).toBeGreaterThanOrEqual(480);
  });

  it('pulls 5, 10, 15, 20 and 25 deg misses to about 0.8, 1.5, 4.8, 13.2 and 25 deg', () => {
    expect(aimOff(5)).toBeCloseTo(0.75, 2);
    expect(aimOff(10)).toBeCloseTo(1.5, 2);
    expect(aimOff(15)).toBeCloseTo(4.8, 2);
    expect(aimOff(20)).toBeCloseTo(13.2, 2);
    expect(aimOff(25)).toBeCloseTo(25, 6);
  });

  it('keeps the edge fade: full pull to half the cone, zero at the cone edge', () => {
    const half = A.coneDeg / 2;
    expect(aimOff(half)).toBeCloseTo(half * (1 - A.strength), 5);
    expect(aimOff(A.coneDeg - 0.01)).toBeGreaterThan(A.coneDeg - 0.1);
  });

  it('is not a lock-on: the aim still moves one way as the thumb sweeps across an enemy', () => {
    let prev = Number.NEGATIVE_INFINITY;
    for (let d = -30; d <= 30; d += 0.5) {
      const out = assistAngle(rad(d), P, [e(0)], A);
      expect(out).toBeGreaterThan(prev);
      prev = out;
    }
  });

  it('is not a lock-on: aiming between two enemies stays between them, with no flick', () => {
    const pair = [e(-12), e(12)];
    expect(assistAngle(0, P, pair, A)).toBeCloseTo(0, 9);
    let prev = assistAngle(rad(-6), P, pair, A);
    for (let d = -5.9; d <= 6; d += 0.1) {
      const out = assistAngle(rad(d), P, pair, A);
      expect(Math.abs(out - prev)).toBeLessThan(rad(1)); // no jump between enemies
      expect(Math.abs(out)).toBeLessThan(rad(12)); // never reaches either enemy
      prev = out;
    }
  });

  it('is not a lock-on: aiming away from a crowd stays raw', () => {
    const crowd = [e(40), e(55), e(-45), e(70, 200)];
    for (const d of [0, 5, 10]) expect(assistAngle(rad(d), P, crowd, A)).toBe(rad(d));
  });
});

describe('hit share of rough thumb aim (deterministic model, scripts/probe/aimAssistHitShare.mjs)', () => {
  const A = GAME_CFG.touch.aimAssist;
  const mean = (cfg, err) =>
    DISTANCES.reduce((p, d) => p + hitShare(cfg, err, d), 0) / DISTANCES.length;

  it('helps a thumb 10, 15 and 20 deg off a moving enemy: clearly more shots land', () => {
    for (const err of ERRORS) expect(mean(A, err)).toBeGreaterThan(mean(BEFORE, err));
    expect(mean(A, 10)).toBeGreaterThanOrEqual(mean(BEFORE, 10) + 0.2);
    expect(mean(A, 15)).toBeGreaterThanOrEqual(0.4);
    expect(mean(BEFORE, 15)).toBe(0);
  });
});
