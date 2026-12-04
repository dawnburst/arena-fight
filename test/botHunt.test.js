import { describe, expect, it } from 'vitest';
import { HUNT_AFTER_MS, HUNT_MAX_ENEMIES, shouldHunt } from '../scripts/play/lib/hunt.mjs';

const base = { bossAlive: false, enemyCount: 2, msSinceEnemyNear: HUNT_AFTER_MS };

describe('shouldHunt', () => {
  it('fires with <= 2 enemies left and none near for 8 s', () => {
    expect(HUNT_MAX_ENEMIES).toBe(2);
    expect(shouldHunt(base)).toBe(true);
    expect(shouldHunt({ ...base, enemyCount: 1 })).toBe(true);
  });

  it('does not fire with 3 or more enemies left', () => {
    expect(shouldHunt({ ...base, enemyCount: 3 })).toBe(false);
  });

  it('does not fire while a boss is alive', () => {
    expect(shouldHunt({ ...base, bossAlive: true })).toBe(false);
  });

  it('does not fire before 8 s', () => {
    expect(shouldHunt({ ...base, msSinceEnemyNear: HUNT_AFTER_MS - 1 })).toBe(false);
  });

  it('has nothing to hunt with no enemies', () => {
    expect(shouldHunt({ ...base, enemyCount: 0 })).toBe(false);
  });
});
