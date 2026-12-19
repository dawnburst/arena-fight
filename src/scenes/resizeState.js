// AF-0136: UI state that Store/Loadout carry through their restart-on-resize.
// Honoured only when the restart data holds the `resumeUi` key, which onResize
// sets and create() consumes (deletes) so a reused data object never leaks it.
export const STORE_TABS = ['weapons', 'mods', 'skins'];

// Validates a carried list index: non-negative integer clamped to [0, count-1].
// Anything non-numeric, negative or fractional falls back to 0.
export function clampIndex(value, count) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) return 0;
  return Math.min(n, Math.max(0, count - 1));
}

// Reads and clears carried Store state. The entry count is only known after
// the first refresh(), which re-clamps selectedIndex against the real entries.
export function takeStoreResume(data) {
  const r = data?.resumeUi;
  if (data) delete data.resumeUi;
  if (!r || typeof r !== 'object') return { tab: 'weapons', selectedIndex: 0 };
  const tab = STORE_TABS.includes(r.tab) ? r.tab : 'weapons';
  return { tab, selectedIndex: clampIndex(r.selectedIndex, Number.MAX_SAFE_INTEGER) };
}

export function takeLoadoutResume(data, slotCount) {
  const r = data?.resumeUi;
  if (data) delete data.resumeUi;
  if (!r || typeof r !== 'object') return { slotIndex: 0 };
  return { slotIndex: clampIndex(r.slotIndex, slotCount) };
}

// AF-0153: Achievements carries its category tab, tile cursor and open detail
// popup (read-only) through a resize restart. selectedIndex is re-clamped by
// refresh() against the real tile count; the category is validated here.
export function takeAchievementsResume(data, categoryCount) {
  const r = data?.resumeUi;
  if (data) delete data.resumeUi;
  if (!r || typeof r !== 'object') return { categoryIndex: 0, selectedIndex: 0, popupOpen: false };
  return {
    categoryIndex: clampCategory(r.categoryIndex, categoryCount),
    selectedIndex: clampIndex(r.selectedIndex, Number.MAX_SAFE_INTEGER),
    popupOpen: r.popupOpen === true,
  };
}

// AF-0158: Monsters carries its screen (main grid, BOSSES grid or a detail
// view), both grid cursors and the open entry through a resize restart and a
// DEMO round trip. Anything stale or malformed resets the whole state to the
// main grid at card 0 rather than half-restoring it.
export const MONSTERS_MODES = ['gallery', 'bossGallery', 'detail'];

const monstersDefault = () => ({
  mode: 'gallery',
  mainIndex: 0,
  bossIndex: 0,
  detailId: null,
  detailReturn: 'gallery',
});

const inRange = (v, count) => Number.isInteger(v) && v >= 0 && v < count;

// detailIds: { regular: string[], boss: string[] } of the valid ids per grid.
export function takeMonstersResume(data, mainCount, bossCount, detailIds) {
  const r = data?.resumeUi;
  if (data) delete data.resumeUi;
  if (!r || typeof r !== 'object') return monstersDefault();
  if (!MONSTERS_MODES.includes(r.mode)) return monstersDefault();
  if (!inRange(r.mainIndex, mainCount) || !inRange(r.bossIndex, bossCount)) {
    return monstersDefault();
  }
  const out = {
    ...monstersDefault(),
    mode: r.mode,
    mainIndex: r.mainIndex,
    bossIndex: r.bossIndex,
  };
  if (r.mode === 'detail') {
    const from = r.detailReturn === 'bossGallery' ? 'bossGallery' : 'gallery';
    const ids = from === 'bossGallery' ? detailIds?.boss : detailIds?.regular;
    if (typeof r.detailId !== 'string' || !ids?.includes(r.detailId)) return monstersDefault();
    out.detailId = r.detailId;
    out.detailReturn = from;
  }
  return out;
}

// Out-of-range categories reset to the first tab rather than clamping to the last.
function clampCategory(value, count) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n < count ? n : 0;
}
