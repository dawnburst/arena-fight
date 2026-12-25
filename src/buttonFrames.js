// Pixel-art frames for the main menu and pause buttons (AF-0214).
//
// Each button is composed at its real size from a 48x48 nine-slice image onto a
// cached canvas texture, with the light-grey rim multiplied by the action colour
// first. No setTint, so WebGL and Canvas draw the same pixels.
//
// Cache keys hold size, colour and state, never the canvas size, so resizing or
// rotating adds nothing. MAX_FRAME_TEXTURES is a backstop: past it, the least
// recently used textures that no live image shows are removed.

import { assetPath } from './assetPath.js';

export const FRAME_SOURCES = {
  normal: { key: 'ui-button', path: 'assets/ui/button.png' },
  selected: { key: 'ui-button-selected', path: 'assets/ui/button-selected.png' },
};
export const FRAME_SLICE = 16;
// The frame is drawn this far outside the button box on every side, the reach of
// the selected Graphics stroke it replaces.
export const FRAME_OUTSET = 2;
export const FRAME_PREFIX = 'btnframe-';
// The menu and pause rows need about 30.
export const MAX_FRAME_TEXTURES = 40;

// Pixels with no channel this bright are the centre and outline: never coloured.
const DARK = 40;
const NEAREST = 1; // Phaser.Textures.FilterMode.NEAREST

// Per texture manager: key -> images that have shown it, least recently used first.
const caches = new WeakMap();
let built = 0;

// Textures composed since boot (read by the e2e hook).
export function framesBuilt() {
  return built;
}

export function preloadButtonFrames(scene) {
  for (const { key, path } of Object.values(FRAME_SOURCES)) {
    if (!scene.textures.exists(key)) scene.load.image(key, assetPath(path));
  }
}

export function hasButtonFrames(scene) {
  return Object.values(FRAME_SOURCES).every(({ key }) => scene.textures?.exists(key));
}

// The nine [sx, sy, sw, sh, dx, dy, dw, dh] blits for a `width` x `height`
// frame. Corners keep their size; edges and centre stretch along one or both axes.
export function sliceRects(srcWidth, srcHeight, slice, width, height) {
  const spans = (src, dst) => [
    [0, slice, 0, slice],
    [slice, src - 2 * slice, slice, dst - 2 * slice],
    [src - slice, slice, dst - slice, slice],
  ];
  const rects = [];
  for (const [sy, sh, dy, dh] of spans(srcHeight, height)) {
    for (const [sx, sw, dx, dw] of spans(srcWidth, width)) {
      rects.push([sx, sy, sw, sh, dx, dy, dw, dh]);
    }
  }
  return rects;
}

// Multiplies the rim pixels of RGBA bytes by `color`, in place.
export function colorRim(data, color) {
  const rgb = [(color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff];
  for (let i = 0; i < data.length; i += 4) {
    if (Math.max(data[i], data[i + 1], data[i + 2]) < DARK) continue;
    for (let c = 0; c < 3; c++) data[i + c] = Math.round((data[i + c] * rgb[c]) / 255);
  }
  return data;
}

export function frameTextureKey(width, height, color, selected) {
  const hex = (color & 0xffffff).toString(16).padStart(6, '0');
  return `${FRAME_PREFIX}${selected ? 'selected' : 'normal'}-${width}x${height}-${hex}`;
}

function compose(textures, key, width, height, color, selected) {
  const source = FRAME_SOURCES[selected ? 'selected' : 'normal'];
  const image = textures.get(source.key).getSourceImage();
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, image.width, image.height);
  colorRim(pixels.data, color);
  ctx.putImageData(pixels, 0, 0);

  const texture = textures.createCanvas(key, width, height);
  const out = texture.getContext();
  out.imageSmoothingEnabled = false;
  for (const rect of sliceRects(image.width, image.height, FRAME_SLICE, width, height)) {
    out.drawImage(canvas, ...rect);
  }
  texture.refresh();
  // Hard pixels in both renderers, also when the button or canvas is scaled.
  texture.setFilter(NEAREST);
  built += 1;
}

function evict(textures, cache, keep) {
  for (const [key, users] of cache) {
    if (cache.size <= MAX_FRAME_TEXTURES) return;
    if (key === keep || [...users].some((image) => image.texture?.key === key)) continue;
    textures.remove(key);
    cache.delete(key);
  }
}

// The texture key for a button of this box size, composing it on first use.
// Null when the source art is missing or the texture cannot be built.
export function frameTexture(scene, { width, height, color, selected }) {
  if (!hasButtonFrames(scene)) return null;
  const { textures } = scene;
  const w = width + 2 * FRAME_OUTSET;
  const h = height + 2 * FRAME_OUTSET;
  const key = frameTextureKey(w, h, color, selected);
  let cache = caches.get(textures);
  if (!cache) {
    cache = new Map();
    caches.set(textures, cache);
  }
  try {
    if (!textures.exists(key)) compose(textures, key, w, h, color, selected);
  } catch {
    if (textures.exists(key)) textures.remove(key);
    return null;
  }
  const users = cache.get(key) ?? new Set();
  cache.delete(key); // re-inserted as the most recently used
  cache.set(key, users);
  evict(textures, cache, key);
  return key;
}

// Composes both states up front, so changing the selection builds nothing.
export function prepareButtonFrames(scene, width, height, color) {
  for (const selected of [false, true]) {
    frameTexture(scene, { width, height, color, selected });
  }
}

// An image for one button's frame, for showButtonFrame to fill, or null when the
// art is missing. Its top-left goes FRAME_OUTSET outside the button's.
export function addButtonFrame(scene) {
  if (!hasButtonFrames(scene)) return null;
  return scene.add
    .image(-FRAME_OUTSET, -FRAME_OUTSET, FRAME_SOURCES.normal.key)
    .setOrigin(0)
    .setAlpha(0);
}

// Puts the frame for this state on `image`. False means the caller must draw the
// Graphics button instead. Visibility stays the caller's.
export function showButtonFrame(scene, image, spec) {
  if (!image) return false;
  const key = frameTexture(scene, spec);
  if (!key) {
    image.setAlpha(0);
    return false;
  }
  image.setTexture(key).setAlpha(1);
  const users = caches.get(scene.textures).get(key);
  if (!users.has(image)) {
    users.add(image);
    image.once('destroy', () => users.delete(image));
  }
  return true;
}
