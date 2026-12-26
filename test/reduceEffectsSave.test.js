import { beforeEach, describe, expect, it } from 'vitest';
import { Save } from '../src/save.js';

// AF-0237: Save.settings.reduceEffects is an optional field with a default. The
// save version stays 6 and no migration runs (test/saveCompat.test.js is untouched).

beforeEach(() => {
  localStorage.clear();
  Save._clearCache();
});

describe('reduceEffects', () => {
  it('defaults to false', () => {
    expect(Save.get().settings.reduceEffects).toBe(false);
  });
  it('the setter persists and leaves the other settings alone', () => {
    const before = Save.get().settings;
    Save.setReduceEffects(true);
    const after = Save.get().settings;
    expect(after.reduceEffects).toBe(true);
    expect({ ...after, reduceEffects: before.reduceEffects }).toEqual(before);
    expect(JSON.parse(localStorage.getItem('arenaFight.save.v1')).settings.reduceEffects).toBe(
      true,
    );
    expect(Save.get().version).toBe(6);
    Save.setReduceEffects(false);
    expect(Save.get().settings.reduceEffects).toBe(false);
  });
  it('a save written before the field existed reads false and is not migrated', () => {
    const old = JSON.parse(JSON.stringify(Save.get()));
    delete old.settings.reduceEffects;
    localStorage.setItem('arenaFight.save.v1', JSON.stringify(old));
    Save._clearCache();
    expect(Save.get().settings.reduceEffects).toBe(false);
    expect(Save.get().version).toBe(6);
  });
});
