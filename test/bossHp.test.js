import { describe, expect, it } from 'vitest';
import { bossMaxHp } from '../src/bossStats.js';
import { CFG } from '../src/config.js';

// Boss HP per tier (AF-0016 owner tune): linear up to hpRampFromTier, steeper after.
describe('bossMaxHp', () => {
  const linear = (t) => CFG.boss.baseHp + CFG.boss.hpPerTier * (t - 1);

  it('matches the linear curve up to the ramp tier', () => {
    for (let t = 1; t <= CFG.boss.hpRampFromTier; t++) expect(bossMaxHp(t)).toBe(linear(t));
  });

  it('adds a quadratic ramp past it', () => {
    const t = CFG.boss.hpRampFromTier + 3;
    expect(bossMaxHp(t)).toBe(linear(t) + CFG.boss.hpRampPerTier2 * 9);
  });

  it('is pinned per tier (waves 10..100)', () => {
    const hp = Array.from({ length: 10 }, (_, i) => bossMaxHp(i + 1));
    expect(hp).toEqual([126, 231, 336, 441, 546, 699, 948, 1293, 1734, 2271]);
  });

  it('rises every tier and the step grows past the ramp', () => {
    let prevStep = 0;
    for (let t = 2; t <= 10; t++) {
      const step = bossMaxHp(t) - bossMaxHp(t - 1);
      expect(step).toBeGreaterThan(0);
      expect(step).toBeGreaterThanOrEqual(prevStep);
      prevStep = step;
    }
  });
});
