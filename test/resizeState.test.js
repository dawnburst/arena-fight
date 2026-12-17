import { describe, expect, it } from 'vitest';
import { clampIndex, takeLoadoutResume, takeStoreResume } from '../src/scenes/resizeState.js';

describe('clampIndex', () => {
  it('keeps valid, clamps high, rejects negative and non-numeric', () => {
    expect(clampIndex(2, 5)).toBe(2);
    expect(clampIndex(9, 5)).toBe(4);
    expect(clampIndex(-1, 5)).toBe(0);
    expect(clampIndex('abc', 5)).toBe(0);
    expect(clampIndex(undefined, 5)).toBe(0);
    expect(clampIndex(1.5, 5)).toBe(0);
    expect(clampIndex(3, 0)).toBe(0);
  });
});

describe('takeStoreResume', () => {
  it('defaults without carried state', () => {
    expect(takeStoreResume({})).toEqual({ tab: 'weapons', selectedIndex: 0 });
    expect(takeStoreResume(undefined)).toEqual({ tab: 'weapons', selectedIndex: 0 });
  });
  it('carries a valid tab and index, and consumes them', () => {
    const data = { returnScene: 'X', resumeUi: { tab: 'skins', selectedIndex: 3 } };
    expect(takeStoreResume(data)).toEqual({ tab: 'skins', selectedIndex: 3 });
    expect(data.resumeUi).toBeUndefined();
    expect(takeStoreResume(data)).toEqual({ tab: 'weapons', selectedIndex: 0 });
  });
  it('falls back on an invalid tab or index', () => {
    expect(takeStoreResume({ resumeUi: { tab: 'nope', selectedIndex: -4 } })).toEqual({
      tab: 'weapons',
      selectedIndex: 0,
    });
    expect(takeStoreResume({ resumeUi: { tab: 'mods', selectedIndex: 'x' } }).selectedIndex).toBe(
      0,
    );
  });
});

describe('takeLoadoutResume', () => {
  it('clamps the slot to the slot count', () => {
    expect(takeLoadoutResume({ resumeUi: { slotIndex: 2 } }, 5)).toEqual({ slotIndex: 2 });
    expect(takeLoadoutResume({ resumeUi: { slotIndex: 99 } }, 5)).toEqual({ slotIndex: 4 });
    expect(takeLoadoutResume({ resumeUi: { slotIndex: -1 } }, 5)).toEqual({ slotIndex: 0 });
    expect(takeLoadoutResume({}, 5)).toEqual({ slotIndex: 0 });
  });
});
