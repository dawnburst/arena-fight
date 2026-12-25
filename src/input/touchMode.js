import { Save } from '../save.js';

// Returns true when the primary pointer is coarse (a touchscreen). Guarded so it
// can run in non-browser environments (tests) without a matchMedia polyfill.
export function isCoarsePointer() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  );
}

// Resolves the persisted override ('auto' | 'on' | 'off') against auto-detection.
// `coarse` is injectable so this stays unit-testable without matchMedia.
export function resolveTouchMode(override, coarse = isCoarsePointer()) {
  if (override === 'on') return true;
  if (override === 'off') return false;
  return coarse; // 'auto' or undefined
}

let lockedTouch = null;

// Latches the touch mode for the rest of the page session. main.js calls this
// once at boot; afterwards touchActive() ignores Settings changes, because the
// scale mode, body.touch class, viewport and orientation lock were chosen at
// boot and a live flip would leave the UI half-switched ("applies on reload").
export function lockTouchModeAtBoot() {
  lockedTouch = resolveTouchMode(Save.get().settings?.touchControls);
  return lockedTouch;
}

// Test-only: drops the boot latch.
export function _resetTouchModeLock() {
  lockedTouch = null;
}

// The boot-latched touch mode once main.js has locked it; before that it is
// resolved live from the save. Changing the setting takes effect on reload.
export function touchActive() {
  if (lockedTouch !== null) return lockedTouch;
  return resolveTouchMode(Save.get().settings?.touchControls);
}
