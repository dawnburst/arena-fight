import { describe, expect, it } from 'vitest';
import { CFG } from '../src/config.js';
import { ENEMY_BESTIARY } from '../src/enemies.js';

// "Appears: Wave N" must be the first wave the player can actually meet the
// enemy: boss waves never run the normal spawn cadence.
function firstRealWave(entry) {
  const from =
    entry.id === 'swarmer' ? (CFG.enemy.appearFromWave ?? 1) : CFG[entry.id].appearFromWave;
  let n = Math.max(1, from);
  while (n % CFG.boss.everyNWaves === 0) n++;
  return n;
}

describe('bestiary firstWave', () => {
  const regular = ENEMY_BESTIARY.filter((e) => e.id !== 'boss' && !e.id.startsWith('boss-'));
  it('covers the regular enemies', () => {
    expect(regular.length).toBe(13);
  });
  for (const entry of regular) {
    it(`${entry.name} appears on its first non-boss wave`, () => {
      expect(entry.firstWave).toBe(`Wave ${firstRealWave(entry)}`);
    });
  }
});
