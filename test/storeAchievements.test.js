import { describe, expect, it } from 'vitest';
import { evaluateStoreUnlocks, storeUnlockMessage } from '../src/achievements.js';
import { WEAPONS } from '../src/catalog.js';

const allWeapons = WEAPONS.map((w) => w.id);
const save = (over = {}) => ({
  ownedWeapons: ['pistol'],
  achievements: [],
  stats: {},
  ...over,
});

describe('store purchase achievement evaluation', () => {
  it('returns arsenal when every weapon is owned', () => {
    expect(evaluateStoreUnlocks(save({ ownedWeapons: allWeapons }))).toEqual(['arsenal']);
  });

  it('unlocks nothing while the weapon set is incomplete', () => {
    expect(evaluateStoreUnlocks(save({ ownedWeapons: allWeapons.slice(1) }))).toEqual([]);
  });

  it('never returns run-only achievements without a run', () => {
    const ids = evaluateStoreUnlocks(save({ ownedWeapons: allWeapons }));
    for (const id of ['sharpshooter', 'untouchable', 'first-blood']) {
      expect(ids).not.toContain(id);
    }
  });

  it('is idempotent once the unlock is persisted', () => {
    const s = save({ ownedWeapons: allWeapons });
    s.achievements = evaluateStoreUnlocks(s);
    expect(evaluateStoreUnlocks(s)).toEqual([]);
  });

  it('formats a one-line message from the tier name and points', () => {
    expect(storeUnlockMessage(['arsenal'])).toBe('Achievement unlocked — Arsenal +100 pts');
    expect(storeUnlockMessage(['arsenal', 'arsenal']).includes('\n')).toBe(false);
    expect(storeUnlockMessage([])).toBe('');
  });
});
