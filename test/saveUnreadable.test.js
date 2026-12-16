import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Save } from '../src/save.js';

// AF-0050: a save the game cannot read must never be destroyed.
const KEY = 'arenaFight.save.v1';
const BACKUP = 'arenaFight.save.backup';

describe('unreadable saves are never destroyed', () => {
  let warnSpy;
  beforeEach(() => {
    localStorage.clear();
    Save._clearCache();
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => warnSpy.mockRestore());

  it('newer-version save stays byte-identical through every write path', () => {
    const raw = JSON.stringify({ version: 7, wallet: 54321, future: { a: 1 } });
    localStorage.setItem(KEY, raw);
    expect(Save.get().wallet).toBe(0);
    expect(Save.isReadOnly()).toBe(true);
    Save.addToWallet(100);
    Save.set((s) => ({ ...s, wallet: 5 }));
    Save.buyWeapon('burst', 0);
    Save.recordRun({ wave: 3, score: 10, coinsEarned: 5 });
    expect(localStorage.getItem(KEY)).toBe(raw);
    // The session still works from the in-memory cache.
    expect(Save.get().stats.runsPlayed).toBe(1);
  });

  it('is not read-only for empty, current or migrated saves', () => {
    Save.get();
    expect(Save.isReadOnly()).toBe(false);
    localStorage.setItem(KEY, JSON.stringify({ version: 1, wallet: 9 }));
    Save._clearCache();
    Save.get();
    expect(Save.isReadOnly()).toBe(false);
  });

  it('keeps corrupt JSON byte-identical in the backup key', () => {
    const raw = '{"version":5,"wallet":12345,';
    localStorage.setItem(KEY, raw);
    expect(Save.get().wallet).toBe(0);
    Save.addToWallet(10);
    expect(localStorage.getItem(BACKUP)).toBe(raw);
    expect(Save.isReadOnly()).toBe(false);
  });

  it('keeps a non-object save in the backup key', () => {
    localStorage.setItem(KEY, '[1,2,3]');
    Save.get();
    expect(localStorage.getItem(BACKUP)).toBe('[1,2,3]');
  });

  it('keeps the bytes of a save that cannot be migrated', () => {
    const raw = JSON.stringify({ version: 0, wallet: 77 });
    localStorage.setItem(KEY, raw);
    Save.get();
    expect(localStorage.getItem(BACKUP)).toBe(raw);
  });

  it('does not overwrite a valid backup with a later corrupt save', () => {
    const good = JSON.stringify({ version: 5, wallet: 800 });
    localStorage.setItem(BACKUP, good);
    localStorage.setItem(KEY, 'not json');
    Save.get();
    Save.addToWallet(1);
    expect(localStorage.getItem(BACKUP)).toBe(good);
  });

  it('replaces a backup that itself does not parse', () => {
    localStorage.setItem(BACKUP, 'garbage');
    localStorage.setItem(KEY, 'not json');
    Save.get();
    expect(localStorage.getItem(BACKUP)).toBe('not json');
  });

  it('reset still writes defaults and leaves an existing backup alone', () => {
    const backup = JSON.stringify({ version: 5, wallet: 1 });
    localStorage.setItem(BACKUP, backup);
    Save.addToWallet(5);
    Save.reset();
    expect(JSON.parse(localStorage.getItem(KEY)).wallet).toBe(0);
    expect(localStorage.getItem(BACKUP)).toBe(backup);
  });
});
