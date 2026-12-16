import { describe, expect, it } from 'vitest';
import { ENEMY_BODY_CENTER, enemyBodyOffsetX } from '../src/enemyBodyCenter.js';

describe('enemyBodyOffsetX', () => {
  it('mirrors the body centre about the 64 px frame when flipped', () => {
    for (const c of Object.values(ENEMY_BODY_CENTER)) {
      const r = 10;
      const plain = enemyBodyOffsetX(c.x, r, false) + r;
      const flipped = enemyBodyOffsetX(c.x, r, true) + r;
      expect(plain).toBeCloseTo(c.x);
      expect(flipped).toBeCloseTo(64 - c.x);
      expect(plain + flipped).toBeCloseTo(64);
    }
  });
});
