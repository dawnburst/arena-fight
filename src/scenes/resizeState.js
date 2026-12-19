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

// Out-of-range categories reset to the first tab rather than clamping to the last.
function clampCategory(value, count) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n < count ? n : 0;
}
