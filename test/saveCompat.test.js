// Save compatibility contract (owner rule, 2026-12-16).
//
// The save format is frozen at version 6 and may only grow by adding optional
// fields. An older build left open in a tab must be able to read a save
// written by a newer build and write it back without losing anything.
//
// If a test here fails, the change breaks that rule. Do not edit FROZEN_VERSION
// or remove a line from FROZEN_FIELDS to make it pass: both need the owner's
// explicit approval (see CLAUDE.md, "Save compatibility").
import { beforeEach, describe, expect, it } from 'vitest';
import { Save } from '../src/save.js';

const KEY = 'arenaFight.save.v1';
const FROZEN_VERSION = 6;

// Every field of the version-6 save, as `path: type`. New fields may be added
// to the save without touching this list; nothing here may be removed, renamed
// or change type.
const FROZEN_FIELDS = {
  version: 'number',
  wallet: 'number',
  ownedWeapons: 'array',
  ownedMods: 'array',
  ownedSkins: 'array',
  'loadout.weapon': 'string',
  'loadout.weapons': 'array',
  'loadout.mods': 'array',
  'loadout.skin': 'string',
  'settings.backgroundId': 'string',
  'settings.musicEnabled': 'boolean',
  'settings.musicVolume': 'number',
  'settings.sfxEnabled': 'boolean',
  'settings.sfxVolume': 'number',
  'settings.touchControls': 'string',
  // null = device default; true/false = the player's choice.
  'settings.fullscreen': 'null',
  'stats.runsPlayed': 'number',
  'stats.bestWave': 'number',
  'stats.bestScore': 'number',
  'stats.totalCoinsEarned': 'number',
  'stats.bestCombo': 'number',
  'stats.totalKills': 'number',
  'stats.bossesDefeated': 'number',
  achievements: 'array',
  'progress.checkpointWave': 'number',
  tutorialSeen: 'boolean',
};

function typeOf(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function at(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

function stored() {
  return JSON.parse(localStorage.getItem(KEY));
}

describe('save compatibility contract', () => {
  beforeEach(() => {
    localStorage.clear();
    Save._clearCache();
  });

  it('keeps the save format version frozen', () => {
    expect(Save.get().version).toBe(FROZEN_VERSION);
    Save.addToWallet(1);
    expect(stored().version).toBe(FROZEN_VERSION);
  });

  it('keeps every version-6 field, with the same type', () => {
    const fresh = Save.get();
    for (const [path, type] of Object.entries(FROZEN_FIELDS)) {
      expect(typeOf(at(fresh, path)), `save field "${path}"`).toBe(type);
    }
  });

  it('keeps fields a newer build added, through a read and a write', () => {
    // A save from a future build: same version, extra optional fields at the
    // top level and inside existing groups.
    const future = {
      ...Save.get(),
      wallet: 777,
      futureTopLevel: { a: 1, list: [1, 2, 3] },
    };
    future.settings = { ...future.settings, futureSetting: 'x' };
    future.stats = { ...future.stats, futureStat: 42 };
    localStorage.setItem(KEY, JSON.stringify(future));
    Save._clearCache();

    // This (older) build reads it without resetting...
    expect(Save.get().wallet).toBe(777);

    // ...and writes it back with the unknown fields intact.
    Save.addToWallet(3);
    const after = stored();
    expect(after.wallet).toBe(780);
    expect(after.futureTopLevel).toEqual({ a: 1, list: [1, 2, 3] });
    expect(after.settings.futureSetting).toBe('x');
    expect(after.stats.futureStat).toBe(42);
  });
});
