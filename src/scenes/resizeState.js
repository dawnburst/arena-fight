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
