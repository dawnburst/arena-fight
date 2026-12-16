import { afterEach, describe, expect, it } from 'vitest';
import { ACHIEVEMENTS_BY_ID, formatCount } from '../src/achievements.js';

const original = Number.prototype.toLocaleString;

// Simulate a browser whose default locale is not en-US.
function setBrowserLocale(locale) {
  Number.prototype.toLocaleString = function (loc, opts) {
    return original.call(this, loc ?? locale, opts);
  };
}

afterEach(() => {
  Number.prototype.toLocaleString = original;
});

describe('achievement number formatting', () => {
  it.each(['de-DE', 'fr-FR', 'hi-IN', 'ar-EG'])('ignores the browser locale (%s)', (locale) => {
    setBrowserLocale(locale);
    expect(formatCount(1000)).toBe('1,000');
    expect(formatCount(100000)).toBe('100,000');
    expect(formatCount(100)).toBe('100');
    expect(ACHIEVEMENTS_BY_ID.slayer.descriptionFor(1000)).toBe('Defeat 1,000 enemies in total.');
    expect(ACHIEVEMENTS_BY_ID.slayer.descriptionFor(100)).toBe('Defeat 100 enemies in total.');
    expect(ACHIEVEMENTS_BY_ID.treasure.descriptionFor(100000)).toBe('Earn 100,000 coins in total.');
  });
});
