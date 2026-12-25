// Responsive viewport + fullscreen manager.
//
// Desktop windowed stays pixel-identical to the fixed 800x600 canvas (Scale.NONE).
// Desktop fullscreen switches to FIT so the 4:3 layout scales up centered, then
// back to exact 800x600 on exit. Mobile/touch holds a fixed logical HEIGHT (600)
// and grows the logical WIDTH to match the device's window aspect, so Scale.FIT
// fills the screen edge-to-edge with no letterbox bars.
//
// The pure helpers (mobileGameSize, resolveInitialScaleConfig) are unit-tested;
// the DOM/Phaser-bound managers are excluded from coverage like the other
// device-only modules in src/input.

import Phaser from 'phaser';
import { CFG } from './config.js';
import { touchActive } from './input/touchMode.js';
import { Save } from './save.js';

const BASE_WIDTH = CFG.arena.width; // 800 — desktop/base width
const BASE_HEIGHT = CFG.arena.height; // 600 — fixed logical height on every platform

// Clamp the mobile logical width so an extreme aspect ratio can't produce an
// absurdly wide (or narrow) arena.
export const MOBILE_MIN_WIDTH = 600;
export const MOBILE_MAX_WIDTH = 1400;

// Compute the logical mobile game size whose aspect matches the window. Holding
// height at BASE_HEIGHT and setting width = round(height * winW/winH) makes the
// logical aspect equal the window aspect, so Scale.FIT fills with no bars.
export function mobileGameSize(winW, winH, opts = {}) {
  const height = opts.height ?? BASE_HEIGHT;
  const minW = opts.minWidth ?? MOBILE_MIN_WIDTH;
  const maxW = opts.maxWidth ?? MOBILE_MAX_WIDTH;
  const safeW = Number.isFinite(winW) && winW > 0 ? winW : BASE_WIDTH;
  const safeH = Number.isFinite(winH) && winH > 0 ? winH : BASE_HEIGHT;
  const raw = Math.round(height * (safeW / safeH));
  const width = Math.min(maxW, Math.max(minW, raw));
  return { width, height };
}

// Touch-only HUD scale: the canvas is drawn at displayHeight / 600 on phones, so
// small HUD elements are boosted by the inverse, clamped to [1, max]. Non-touch,
// or an unknown/invalid displayed height, yields exactly 1 (desktop unchanged).
export function hudScaleFor(touch, displayHeight, opts = {}) {
  if (!touch) return 1;
  const max = opts.max ?? CFG.hud.touchScaleMax;
  const base = opts.baseHeight ?? BASE_HEIGHT;
  if (!Number.isFinite(displayHeight) || displayHeight <= 0) return 1;
  return Math.min(max, Math.max(1, base / displayHeight));
}

// Touch-only menu text scale (Store, Monsters): same 600 / displayHeight idea as
// hudScaleFor but capped at CFG.menu.touchFontScaleMax so fixed-column menus do
// not overflow. Non-touch or an invalid displayed height yields exactly 1.
export function menuFontScale(touch, displayHeight, opts = {}) {
  return hudScaleFor(touch, displayHeight, { max: CFG.menu.touchFontScaleMax, ...opts });
}

// Pinch-zoomed (visualViewport.scale > 1): the visual viewport shrinks with every
// pinch step, so it must not drive the layout; use the layout viewport instead.
function usableVisualViewport(w) {
  const vv = w?.visualViewport;
  if (!vv) return null;
  if (Number.isFinite(vv.scale) && vv.scale > 1.01) return null;
  const ok = (n) => Number.isFinite(n) && n > 0;
  return ok(vv.width) && ok(vv.height) ? vv : null;
}

// The VISIBLE size in CSS px. On iOS/iPadOS `innerWidth/innerHeight` (and 100vh)
// include the area under the browser toolbars; `visualViewport` is what the
// player can actually see (AF-0193). Falls back to the window size (also while
// pinch-zoomed).
export function visibleViewportSize(win) {
  const w = win || (typeof window !== 'undefined' ? window : null);
  const vv = usableVisualViewport(w);
  if (vv) return { width: vv.width, height: vv.height };
  return {
    width: w?.innerWidth ?? BASE_WIDTH,
    height: w?.innerHeight ?? BASE_HEIGHT,
  };
}

// Visual viewport offset (panned/keyboard), zero when unusable or zoomed.
export function visualViewportOffset(win) {
  const w = win || (typeof window !== 'undefined' ? window : null);
  const vv = usableVisualViewport(w);
  return { left: vv?.offsetLeft || 0, top: vv?.offsetTop || 0 };
}

const windowSize = visibleViewportSize;

// Pure: the box (position fixed, CSS px) the game container occupies. It is the
// visible viewport minus the safe-area insets (notch, home indicator). In
// fullscreen the element covers the whole screen, so insets and offsets are skipped.
export function containerBox(visible, insets = {}, offset = {}, fullscreen = false) {
  const num = (n) => (!fullscreen && Number.isFinite(n) && n > 0 ? n : 0);
  const left = num(insets.left);
  const right = num(insets.right);
  const top = num(insets.top);
  const bottom = num(insets.bottom);
  return {
    left: fullscreen ? 0 : (offset.left || 0) + left,
    top: fullscreen ? 0 : (offset.top || 0) + top,
    width: Math.max(1, visible.width - left - right),
    height: Math.max(1, visible.height - top - bottom),
  };
}

// env(safe-area-inset-*) is not readable from JS directly, so read it through one
// hidden probe element that is created once and reused. Zeros where unsupported.
let insetProbe = null;
function readSafeInsets() {
  const zero = { top: 0, right: 0, bottom: 0, left: 0 };
  if (typeof document === 'undefined' || !document.body || !window.getComputedStyle) return zero;
  if (!insetProbe?.isConnected) {
    insetProbe = document.createElement('div');
    insetProbe.style.cssText =
      'position:fixed;visibility:hidden;pointer-events:none;width:0;height:0;' +
      'padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) ' +
      'env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
    document.body.appendChild(insetProbe);
  }
  const cs = window.getComputedStyle(insetProbe);
  const read = (v) => Number.parseFloat(v) || 0;
  return {
    top: read(cs.paddingTop),
    right: read(cs.paddingRight),
    bottom: read(cs.paddingBottom),
    left: read(cs.paddingLeft),
  };
}

// Touch only: pin the #game container to the visible viewport (inside the safe
// area) so Phaser FITs into what the player sees rather than into 100vh, which
// on iOS includes the toolbar area. Returns the container's content size.
function fitTouchContainer(host) {
  const win = typeof window !== 'undefined' ? window : null;
  const visible = visibleViewportSize(win);
  const fullscreen =
    typeof document !== 'undefined' &&
    Boolean(document.fullscreenElement ?? document.webkitFullscreenElement);
  const box = containerBox(
    visible,
    fullscreen ? {} : readSafeInsets(),
    visualViewportOffset(win),
    fullscreen,
  );
  const el = host || (typeof document !== 'undefined' ? document.getElementById('game') : null);
  if (el?.style) {
    el.style.position = 'fixed';
    el.style.left = `${box.left}px`;
    el.style.top = `${box.top}px`;
    el.style.width = `${box.width}px`;
    el.style.height = `${box.height}px`;
  }
  return { width: box.width, height: box.height };
}

// Build the Phaser `scale` config block used at boot. Desktop is unchanged from
// today (NONE 800x600); mobile starts at FIT with an aspect-matched width.
export function resolveInitialScaleConfig(touch, win) {
  if (!touch) {
    return { mode: Phaser.Scale.NONE, width: BASE_WIDTH, height: BASE_HEIGHT };
  }
  const { width, height } = windowSize(win);
  const size = mobileGameSize(width, height);
  return {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: size.width,
    height: size.height,
  };
}

// Registers the live resize/fullscreen behaviour against a running game.
// - mobile: recompute the aspect-matched logical width on window resize/rotate
//   and push it via setGameSize (fires Phaser's RESIZE event scenes listen to).
// - desktop: swap the scale mode on fullscreen enter/leave so the fixed layout
//   scales up while fullscreen and returns to exact 800x600 on exit.
export function installViewport(game, { touch } = {}) {
  if (!game?.scale) return;
  const scale = game.scale;

  if (touch) {
    const applyMobileSize = () => {
      // Container first (visual viewport minus safe area), then derive the
      // logical size from it so the FIT box and the aspect always agree.
      const { width, height } = fitTouchContainer(scale.parent);
      const size = mobileGameSize(width, height);
      // Phaser's own window listener only marks the manager dirty, so
      // `parentSize` is stale here and setGameSize/updateScale would FIT the
      // canvas into the previous window. Refresh it first (AF-0048).
      const parentChanged = scale.getParentBounds();
      if (Math.round(scale.width) !== size.width || Math.round(scale.height) !== size.height) {
        scale.setGameSize(size.width, size.height);
      } else if (parentChanged) {
        // Same logical size but a new window: re-FIT the canvas once.
        scale.refresh();
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', applyMobileSize);
      window.addEventListener('orientationchange', applyMobileSize);
      // iOS toolbar show/hide changes the visual viewport without a window resize.
      window.visualViewport?.addEventListener?.('resize', applyMobileSize);
    }
    if (typeof document !== 'undefined') {
      // Entering/leaving fullscreen changes the safe-area/offset rules.
      document.addEventListener('fullscreenchange', applyMobileSize);
      document.addEventListener('webkitfullscreenchange', applyMobileSize);
    }
    applyMobileSize();
    return;
  }

  scale.on(Phaser.Scale.Events.ENTER_FULLSCREEN, () => {
    scale.scaleMode = Phaser.Scale.FIT;
    scale.autoCenter = Phaser.Scale.CENTER_BOTH;
    scale.refresh();
  });
  scale.on(Phaser.Scale.Events.LEAVE_FULLSCREEN, () => {
    scale.scaleMode = Phaser.Scale.NONE;
    scale.autoCenter = Phaser.Scale.NO_CENTER;
    scale.setGameSize(BASE_WIDTH, BASE_HEIGHT);
    scale.refresh();
    // FIT + CENTER_BOTH leaves inflated inline CSS (px width/height plus centering
    // margins) on the canvas. Scale.NONE does not clear them, so without this the
    // canvas keeps its fullscreen size and the page overflows with scrollbars.
    const canvas = scale.canvas || game.canvas;
    if (canvas?.style) {
      canvas.style.width = `${BASE_WIDTH}px`;
      canvas.style.height = `${BASE_HEIGHT}px`;
      canvas.style.marginLeft = '0px';
      canvas.style.marginTop = '0px';
    }
  });
}

// Best-effort landscape lock after entering fullscreen on mobile (reduces the
// rotate prompt). Rejection is expected on desktop/unsupported browsers.
function lockLandscape() {
  try {
    const orientation = typeof screen !== 'undefined' ? screen.orientation : null;
    const result = orientation?.lock?.('landscape');
    result?.catch?.(() => {});
  } catch (_) {
    /* unsupported — ignore */
  }
}

// Resolves the fullscreen preference: an explicit true/false choice wins;
// otherwise (null/undefined) the device default is on for touch, off for desktop.
export function fullscreenPreferred(setting, touch) {
  return typeof setting === 'boolean' ? setting : Boolean(touch);
}

// AF-0232: whether this browser can fullscreen a page element. False on every
// iPhone browser (WebKit allows it only for <video>). Feature detection only.
export function fullscreenSupported(doc = typeof document !== 'undefined' ? document : null) {
  return doc?.fullscreenEnabled === true || doc?.webkitFullscreenEnabled === true;
}

// The current save's resolved fullscreen preference (device-aware).
export function isFullscreenPreferred() {
  return fullscreenPreferred(Save.get().settings?.fullscreen, touchActive());
}

// Enter fullscreen if the preference is on and we aren't already there.
// Must be called from a user-gesture handler (browser requirement).
export function requestFullscreenIfEnabled(scene) {
  if (!scene?.scale) return;
  if (!fullscreenSupported()) return;
  if (!isFullscreenPreferred()) return;
  if (scene.scale.isFullscreen) return;
  try {
    scene.scale.startFullscreen();
    lockLandscape();
  } catch (_) {
    /* fullscreen denied — ignore */
  }
}

// Move the real fullscreen state toward a just-saved preference (never away).
// Call from a user-gesture handler.
export function applyFullscreenPreference(scene, on) {
  const scale = scene?.scale;
  if (!scale) return;
  if (!fullscreenSupported()) return;
  try {
    if (on && !scale.isFullscreen && scale.fullscreen?.available) {
      scale.startFullscreen();
      lockLandscape();
    } else if (!on && scale.isFullscreen) {
      scale.stopFullscreen();
    }
  } catch (_) {
    /* fullscreen denied — ignore */
  }
}

// Toggle fullscreen from a user-gesture handler.
export function toggleFullscreen(scene) {
  if (!scene?.scale) return;
  if (!fullscreenSupported()) return;
  try {
    if (scene.scale.isFullscreen) {
      scene.scale.stopFullscreen();
    } else {
      scene.scale.startFullscreen();
      lockLandscape();
    }
  } catch (_) {
    /* fullscreen denied — ignore */
  }
}
