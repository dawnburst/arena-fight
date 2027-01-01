import { beforeEach, describe, expect, it } from 'vitest';
import { Save } from '../src/save.js';

const KEY = 'arenaFight.save.v1';
const KNOWN = ['mods', 'skin', 'weapon', 'weapons'];

function store(loadout) {
  localStorage.clear();
  Save._clearCache();
  const base = Save.get();
  localStorage.setItem(KEY, JSON.stringify({ ...base, version: 6, loadout }));
  Save._clearCache();
}

describe('Save.setLoadout keeps unknown nested fields (owner rule 2026-12-16)', () => {
  beforeEach(() => {
    localStorage.clear();
    Save._clearCache();
  });

  it('keeps an unknown loadout key in memory and in storage', () => {
    store({
      weapon: 'pistol',
      weapons: ['pistol', null],
      mods: [null, null],
      skin: 'default',
      futureY: 2,
    });
    Save.setLoadout(['pistol', null], [null, null], 'default');
    expect(Save.get().loadout.futureY).toBe(2);
    const stored = JSON.parse(localStorage.getItem(KEY));
    expect(stored.loadout.futureY).toBe(2);
    expect(stored.loadout.weapon).toBe('pistol');
    expect(stored.loadout.weapons).toEqual(['pistol', null]);
    expect(stored.loadout.mods).toEqual([null, null]);
    expect(stored.loadout.skin).toBe('default');
  });

  it.each([
    [['a', 'b']],
    ['junk'],
  ])('malformed loadout %j becomes a plain known-keys object', (bad) => {
    store(bad);
    Save.setLoadout(['pistol', null], [null, null], 'default');
    for (const lo of [Save.get().loadout, JSON.parse(localStorage.getItem(KEY)).loadout]) {
      expect(Array.isArray(lo)).toBe(false);
      expect(typeof lo).toBe('object');
      expect(Object.keys(lo).sort()).toEqual(KNOWN);
    }
  });
});
