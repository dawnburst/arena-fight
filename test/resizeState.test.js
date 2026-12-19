import { describe, expect, it } from 'vitest';
import {
  clampIndex,
  takeAchievementsResume,
  takeLoadoutResume,
  takeMonstersResume,
  takeStoreResume,
} from '../src/scenes/resizeState.js';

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

describe('takeAchievementsResume', () => {
  const D = { categoryIndex: 0, selectedIndex: 0, popupOpen: false };
  it('defaults without carried state', () => {
    expect(takeAchievementsResume({}, 4)).toEqual(D);
    expect(takeAchievementsResume(undefined, 4)).toEqual(D);
  });
  it('carries category, index and popup, and consumes them', () => {
    const data = {
      returnScene: 'X',
      resumeUi: { categoryIndex: 2, selectedIndex: 5, popupOpen: true },
    };
    expect(takeAchievementsResume(data, 4)).toEqual({
      categoryIndex: 2,
      selectedIndex: 5,
      popupOpen: true,
    });
    expect(data.resumeUi).toBeUndefined();
    expect(data.returnScene).toBe('X');
    expect(takeAchievementsResume(data, 4)).toEqual(D);
  });
  it('sends invalid categories to 0 and only accepts popupOpen === true', () => {
    for (const bad of [-1, 4, 99, 'x', 1.5, null, undefined]) {
      expect(takeAchievementsResume({ resumeUi: { categoryIndex: bad } }, 4).categoryIndex).toBe(0);
    }
    expect(takeAchievementsResume({ resumeUi: { popupOpen: 'yes' } }, 4).popupOpen).toBe(false);
    expect(takeAchievementsResume({ resumeUi: { selectedIndex: -3 } }, 4).selectedIndex).toBe(0);
  });
});

describe('takeMonstersResume (AF-0158)', () => {
  const ids = { regular: ['swarmer', 'tank'], boss: ['boss', 'boss-hexweaver'] };
  const def = {
    mode: 'gallery',
    mainIndex: 0,
    bossIndex: 0,
    detailId: null,
    detailReturn: 'gallery',
  };
  const take = (r) => takeMonstersResume({ resumeUi: r }, 14, 10, ids);

  it('defaults without carried state', () => {
    expect(takeMonstersResume({}, 14, 10, ids)).toEqual(def);
    expect(takeMonstersResume(undefined, 14, 10, ids)).toEqual(def);
  });
  it('carries grid and boss cursors', () => {
    expect(take({ mode: 'gallery', mainIndex: 5, bossIndex: 0 })).toEqual({ ...def, mainIndex: 5 });
    expect(take({ mode: 'bossGallery', mainIndex: 13, bossIndex: 4 })).toEqual({
      ...def,
      mode: 'bossGallery',
      mainIndex: 13,
      bossIndex: 4,
    });
  });
  it('carries detail views from either grid', () => {
    expect(
      take({
        mode: 'detail',
        mainIndex: 1,
        bossIndex: 0,
        detailId: 'tank',
        detailReturn: 'gallery',
      }),
    ).toEqual({ ...def, mode: 'detail', mainIndex: 1, detailId: 'tank' });
    expect(
      take({
        mode: 'detail',
        mainIndex: 13,
        bossIndex: 1,
        detailId: 'boss-hexweaver',
        detailReturn: 'bossGallery',
      }),
    ).toEqual({
      mode: 'detail',
      mainIndex: 13,
      bossIndex: 1,
      detailId: 'boss-hexweaver',
      detailReturn: 'bossGallery',
    });
  });
  it.each([
    [{ mode: 'nope', mainIndex: 2, bossIndex: 0 }],
    [{ mode: 'gallery', mainIndex: 14, bossIndex: 0 }],
    [{ mode: 'gallery', mainIndex: -1, bossIndex: 0 }],
    [{ mode: 'gallery', mainIndex: 1.5, bossIndex: 0 }],
    [{ mode: 'bossGallery', mainIndex: 13, bossIndex: 10 }],
    [{ mode: 'detail', mainIndex: 1, bossIndex: 0, detailId: 'ghost', detailReturn: 'gallery' }],
    [{ mode: 'detail', mainIndex: 1, bossIndex: 0, detailId: 'boss', detailReturn: 'gallery' }],
    [{ mode: 'detail', mainIndex: 1, bossIndex: 0, detailReturn: 'gallery' }],
    ['junk'],
  ])('falls back to the main grid for %j', (r) => {
    expect(take(r)).toEqual(def);
  });
  it('consumes resumeUi', () => {
    const data = { returnScene: 'X', resumeUi: { mode: 'gallery', mainIndex: 2, bossIndex: 0 } };
    takeMonstersResume(data, 14, 10, ids);
    expect(data.resumeUi).toBeUndefined();
    expect(takeMonstersResume(data, 14, 10, ids)).toEqual(def);
  });
});
