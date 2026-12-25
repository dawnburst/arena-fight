// Shared scene helpers.

import Phaser from 'phaser';
import { achievementBadgeKey } from '../achievements.js';
import { backgroundKey, backgroundPath, resolveBackground } from '../backgrounds.js';
import { CFG } from '../config.js';
import { touchActive } from '../input/touchMode.js';
import { menuFontScale } from '../viewport.js';

// Touch UI sits above the twin-stick overlay (depth 1000) and the HUD.
const TOUCH_UI_DEPTH = 1500;

// True when the game is running in touch mode (no keyboard). Scenes use this to
// add on-screen equivalents for keyboard-only actions (back, pause/exit, list
// navigation). Desktop returns false, so nothing extra is drawn there.
export function isTouchMode() {
  return touchActive();
}

// Menu text scale for this scene: 1 on desktop, 1..1.3 on touch from the
// displayed canvas height. Read once in create(); restart-on-resize recomputes it.
export function sceneMenuScale(scene) {
  return menuFontScale(isTouchMode(), scene.scale?.displaySize?.height);
}

// '14px' -> scaled px string for small menu text (rounded to whole px).
export function menuFont(base, scale) {
  return `${Math.round(base * scale)}px`;
}

// True when Ctrl, Cmd (Meta) or Alt is held: the key belongs to a browser or OS
// shortcut, so scene keydown handlers must leave it alone. Shift alone is not one.
export function hasCommandModifier(event) {
  return Boolean(event.ctrlKey || event.metaKey || event.altKey);
}

let touchButtonSeq = 0;

// Tab hit zone, in canvas units. It starts TAB_PAD_X left of the label, is
// centred on it vertically and replaces the label as the tap target.
const TAB_WIDTH = 140;
const TAB_HEIGHT = 36;
const TAB_PAD_X = 5;
const TAB_ACTIVE_COLOR = '#ffd54f';
const TAB_IDLE_COLOR = '#bbbbbb';

// Turns a left-aligned text label into a menu tab: a fixed-size hit zone plus an
// underline shown while the tab is active. The label itself never moves. Call
// setActive() after any setText(), so the underline follows the label width.
export function addTab(scene, label, onClick) {
  const zone = scene.add
    .zone(label.x - TAB_PAD_X, label.y + label.height / 2 - TAB_HEIGHT / 2, TAB_WIDTH, TAB_HEIGHT)
    .setOrigin(0)
    .setInteractive({ useHandCursor: true })
    .on('pointerdown', onClick);
  const underline = scene.add
    .rectangle(label.x, label.y + label.height + 2, label.width, 3, 0xffd54f)
    .setOrigin(0);
  // Metadata only, read by the layout check (src/testHooks.js).
  zone.setData('tab', { label, underline });

  return {
    setActive(active) {
      label.setColor(active ? TAB_ACTIVE_COLOR : TAB_IDLE_COLOR);
      underline.setSize(label.width, 3).setVisible(active);
    },
  };
}

// Builds a labelled, tappable button anchored in screen space (fixed to the
// camera, high depth). `(x, y)` is the top-left corner. Returns a small API so
// callers can reposition it on resize, relabel it, toggle visibility, or destroy
// it. Used to expose keyboard actions to touch players.
export function addTouchButton(
  scene,
  { x, y, width = 104, height = 46, label, onClick, fontSize = '16px', color = 0x69f0ae },
) {
  const bg = scene.add.graphics().setDepth(TOUCH_UI_DEPTH).setScrollFactor(0);
  const text = scene.add
    .text(0, 0, label, {
      fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
      fontSize,
      color: '#ffffff',
    })
    .setOrigin(0.5)
    .setDepth(TOUCH_UI_DEPTH + 1)
    .setScrollFactor(0);

  const draw = (held) => {
    bg.clear();
    bg.fillStyle(held ? color : 0x101710, held ? 0.85 : 0.92);
    bg.fillRoundedRect(0, 0, width, height, 8);
    bg.lineStyle(2, color, 1);
    bg.strokeRoundedRect(0, 0, width, height, 8);
  };

  const zone = scene.add
    .zone(0, 0, width, height)
    .setOrigin(0)
    .setScrollFactor(0)
    .setDepth(TOUCH_UI_DEPTH + 2)
    .setInteractive({ useHandCursor: true })
    .on('pointerdown', () => {
      draw(true);
      onClick?.();
    })
    .on('pointerup', () => draw(false))
    .on('pointerout', () => draw(false));

  // Metadata only, read by the crawler's layout check (src/testHooks.js).
  touchButtonSeq += 1;
  const buttonId = `tb${touchButtonSeq}`;
  zone.setData('touchButton', buttonId);
  text.setData('touchLabelOf', buttonId);

  const api = {
    zone,
    bg,
    text,
    width,
    height,
    setLabel(value) {
      text.setText(value);
      return api;
    },
    setPosition(nx, ny) {
      bg.setPosition(nx, ny);
      zone.setPosition(nx, ny);
      text.setPosition(nx + width / 2, ny + height / 2);
      return api;
    },
    setVisible(visible) {
      bg.setVisible(visible);
      text.setVisible(visible);
      zone.setVisible(visible);
      if (visible) zone.setInteractive({ useHandCursor: true });
      else zone.disableInteractive();
      return api;
    },
    destroy() {
      bg.destroy();
      text.destroy();
      zone.destroy();
    },
  };

  draw(false);
  api.setPosition(x, y);
  return api;
}

// Adds (or re-fits) a background image that covers the live canvas with no bars
// and no distortion (cover-fit: scale to the larger of the width/height ratios,
// slight crop allowed). Centered on the canvas. Pass an existing image to refit
// it in place (e.g. on resize) instead of creating a new one.
//
// `scene.scale.width/height` are the live logical dimensions, which match the
// fixed 800x600 on desktop and grow with the device on mobile.
export function coverBackground(scene, key, existing = null) {
  const w = scene.scale.width;
  const h = scene.scale.height;
  const source = scene.textures.get(key).getSourceImage();
  const scale = Math.max(w / source.width, h / source.height);
  const image = existing ?? scene.add.image(0, 0, key);
  image
    .setTexture(key)
    .setOrigin(0.5)
    .setPosition(w / 2, h / 2)
    .setScale(scale);
  return image;
}

// Queues the arena the player picked, if its texture is missing.
export function preloadArenaBackdrop(scene, backgroundId) {
  const background = resolveBackground(backgroundId);
  const key = backgroundKey(background.id);
  if (!scene.textures.exists(key)) scene.load.image(key, backgroundPath(background));
}

// The picked arena behind a dim, under all content. Draws nothing and returns
// false when the image failed to load, which leaves the flat background colour.
export function addArenaBackdrop(scene, backgroundId) {
  const key = backgroundKey(resolveBackground(backgroundId).id);
  if (!scene.textures.exists(key)) return false;
  coverBackground(scene, key).setDepth(-20);
  scene.add
    .rectangle(0, 0, scene.scale.width, scene.scale.height, 0x000000, CFG.menu.arenaDim)
    .setOrigin(0)
    .setDepth(-20);
  return true;
}

const PLATE_COLOR = 0x101710;

// A dark rounded plate behind menu content: above the backdrop, below the text.
export function addPlate(scene, { x, y, w, h }, alpha, color = PLATE_COLOR) {
  const plate = scene.add.graphics().setDepth(-10);
  plate.fillStyle(color, alpha);
  plate.fillRoundedRect(x, y, w, h, 10);
  // Metadata only, read by the layout specs (src/testHooks.js).
  plate.setData('plate', { x, y, w, h });
}

// Locked badge look: darkened but still readable. The fallback ring is a Shape,
// which ignores tints, so it is faded by the same factor instead.
const LOCKED_TINT = 0x808080;
const LOCKED_ALPHA = 0.7;
const LOCKED_SHAPE_ALPHA = 0.5;

// Applies the locked/unlocked visual state to a badge object (image or the
// fallback container). Unlocked = full colour; locked = grey tint + dim alpha.
export function applyBadgeState(obj, unlocked) {
  if (unlocked) obj.clearTint?.();
  else obj.setTint?.(LOCKED_TINT);
  obj.setAlpha(unlocked ? 1 : LOCKED_ALPHA);
  for (const child of obj.list ?? []) {
    if (!child.setTint) child.setAlpha(unlocked ? 1 : LOCKED_SHAPE_ALPHA);
    else if (unlocked) child.clearTint();
    else child.setTint(LOCKED_TINT);
  }
  return obj;
}

// Adds an achievement badge centred at (x, y), sized to `size`. Uses the
// generated PNG when present; otherwise draws a coloured medallion with the
// achievement's emoji as a graceful fallback so the gallery always renders.
// `tier` is a flattened tier object from achievements.js (ACHIEVEMENT_TIERS).
export function addBadge(scene, x, y, tier, { size = 80, unlocked = true } = {}) {
  const key = achievementBadgeKey(tier.tierId);
  let obj;
  if (scene.textures.exists(key)) {
    obj = scene.add.image(x, y, key).setDisplaySize(size, size);
  } else {
    obj = scene.add.container(x, y);
    const ring = scene.add.circle(0, 0, size / 2, tier.color ?? 0xffd24a, 1);
    ring.setStrokeStyle(Math.max(2, size * 0.04), 0x101010, 0.85);
    const glyph = scene.add
      .text(0, 0, tier.icon || '★', { fontSize: `${Math.round(size * 0.46)}px` })
      .setOrigin(0.5);
    obj.add([ring, glyph]);
  }
  // Metadata only, read by the layout specs (src/testHooks.js).
  obj.setData?.('badge', true);
  return applyBadgeState(obj, unlocked);
}

const LOADING_DELAY_MS = 150;
const LOADING_BAR_W = 320;
const LOADING_BAR_H = 14;

// Retro "LOADING..." label + progress bar for the cold-cache preloads of the
// Intro, MainMenu and Game scenes (each pulls several MB on a first visit). Nothing is drawn when the loader has no
// queued files (warm game cache / scene.restart()), and it only appears after a
// short delay so a fast load never flashes it. Uses rectangles/text only, so it
// also works under the headless Phaser boot. Returns a `destroy()` for tests.
export function attachLoadingIndicator(scene) {
  const loader = scene.load;
  if (!loader.list || loader.list.size === 0) return () => {};
  const w = scene.scale.width;
  const h = scene.scale.height;
  const cx = w / 2;
  const cy = h / 2;
  let objects = [];
  let timer = null;
  let done = false;

  const destroy = () => {
    done = true;
    if (timer !== null) clearTimeout(timer);
    timer = null;
    loader.off('progress', onProgress);
    loader.off('fileprogress', onFileProgress);
    loader.off('load', onFileDone);
    loader.off('loaderror', onFileDone);
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, destroy);
    for (const o of objects) o.destroy();
    objects = [];
  };

  let label;
  let fill;
  // Phaser's `progress` only moves when a whole file finishes, and these files
  // are several MB each, so fold in per-file download fractions as well.
  const partial = new Map();
  const total = loader.totalToLoad || loader.list.size;
  let high = 0;
  const render = (value) => {
    // Monotonic: the bar never moves backwards.
    high = Math.max(high, Math.min(1, value));
    const v = high;
    if (!fill) return;
    fill.setScale(v, 1);
    label.setText(`LOADING... ${Math.round(v * 100)}%`);
  };
  const current = () => {
    // Only files still downloading contribute a fraction: Phaser emits
    // `progress` (finished file already counted) before the per-file `load`.
    let sum = 0;
    for (const f of loader.inflight?.entries || []) sum += partial.get(f.key) || 0;
    return loader.progress + sum / Math.max(1, total);
  };
  const onProgress = () => render(current());
  const onFileProgress = (file, fraction) => {
    partial.set(file.key, fraction);
    render(current());
  };
  const onFileDone = (file) => {
    partial.delete(file.key);
  };

  const show = () => {
    timer = null;
    if (done) return;
    const bg = scene.add.rectangle(0, 0, w, h, 0x000000, 1).setOrigin(0).setDepth(1000);
    label = scene.add
      .text(cx, cy - 26, 'LOADING... 0%', {
        fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
        fontSize: '18px',
        color: '#ffd54f',
      })
      .setOrigin(0.5)
      .setDepth(1001);
    const frame = scene.add
      .rectangle(cx, cy + 6, LOADING_BAR_W + 6, LOADING_BAR_H + 6, 0x000000, 1)
      .setStrokeStyle(2, 0xd8d8d8)
      .setDepth(1001);
    fill = scene.add
      .rectangle(cx - LOADING_BAR_W / 2, cy + 6, LOADING_BAR_W, LOADING_BAR_H, 0xffd54f, 1)
      .setOrigin(0, 0.5)
      .setDepth(1002);
    objects = [bg, label, frame, fill];
    render(current());
  };

  loader.on('progress', onProgress);
  loader.on('fileprogress', onFileProgress);
  loader.on('load', onFileDone);
  loader.on('loaderror', onFileDone);
  loader.once('complete', destroy);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, destroy);
  timer = setTimeout(show, LOADING_DELAY_MS);
  return destroy;
}
