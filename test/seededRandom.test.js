import { describe, expect, it } from 'vitest';
import { installSeededRandom, mulberry32 } from '../src/testing/seededRandom.js';

describe('seededRandom', () => {
  it('produces the same sequence for the same seed', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const seqA = Array.from({ length: 20 }, () => a());
    const seqB = Array.from({ length: 20 }, () => b());
    expect(seqA).toEqual(seqB);
  });

  it('produces different sequences for different seeds', () => {
    const a = mulberry32(1);
    const b = mulberry32(2);
    expect(Array.from({ length: 5 }, () => a())).not.toEqual(Array.from({ length: 5 }, () => b()));
  });

  it('yields floats in [0, 1)', () => {
    const next = mulberry32(7);
    for (let i = 0; i < 1000; i++) {
      const v = next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('installs onto a target and restores the original', () => {
    const original = () => 0.5;
    const target = { random: original };
    const restore = installSeededRandom(3, target);
    expect(target.random).not.toBe(original);
    const first = target.random();
    expect(mulberry32(3)()).toBe(first);
    restore();
    expect(target.random).toBe(original);
  });
});
