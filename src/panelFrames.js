// Pixel-art border for the main menu panels (AF-0253).
//
// One 48x48 nine-slice image (light-grey rim, fully transparent centre) is composed
// at the panel's real size onto a cached canvas texture and drawn over the existing
// plate rectangle, which keeps its fill. Same approach as `buttonFrames.js`: NEAREST,
// no setTint, a bounded LRU cache, so WebGL and Canvas draw the same pixels. When the
// art is missing nothing is added and the plate looks as it did before.

import { assetPath } from './assetPath.js';
import { colorRim, sliceRects } from './buttonFrames.js';

export const PANEL_SOURCE = { key: 'ui-panel', path: 'assets/ui/panel.png' };
export const PANEL_SLICE = 16;
export const PANEL_COLOR = 0xffffff; // the approved light grey, unmultiplied
export const PANEL_PREFIX = 'panelframe-';
// A menu shows two or three panels; this is a backstop across resizes.
export const MAX_PANEL_TEXTURES = 12;

const NEAREST = 1; // Phaser.Textures.FilterMode.NEAREST

const caches = new WeakMap();
let built = 0;

// Textures composed since boot.
export function panelFramesBuilt() {
  return built;
}

export function preloadPanelFrame(scene) {
  if (!scene.textures.exists(PANEL_SOURCE.key)) {
    scene.load.image(PANEL_SOURCE.key, assetPath(PANEL_SOURCE.path));
  }
}

export function hasPanelFrame(scene) {
  return Boolean(scene.textures?.exists(PANEL_SOURCE.key));
}

// The slice used for a panel: 16 px, less when the panel is too small for two.
export function panelSlice(width, height, slice = PANEL_SLICE) {
  return Math.max(1, Math.min(slice, Math.floor(Math.min(width, height) / 2)));
}

export function panelTextureKey(width, height, color = PANEL_COLOR) {
  const hex = (color & 0xffffff).toString(16).padStart(6, '0');
  return `${PANEL_PREFIX}${width}x${height}-${hex}`;
}

function compose(textures, key, width, height, color) {
  const image = textures.get(PANEL_SOURCE.key).getSourceImage();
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
  const slice = panelSlice(width, height);
  for (const rect of sliceRects(image.width, image.height, slice, width, height)) {
    out.drawImage(canvas, ...rect);
  }
  texture.refresh();
  texture.setFilter(NEAREST);
  built += 1;
}

function evict(textures, cache, keep) {
  for (const [key, users] of cache) {
    if (cache.size <= MAX_PANEL_TEXTURES) return;
    if (key === keep || [...users].some((image) => image.texture?.key === key)) continue;
    textures.remove(key);
    cache.delete(key);
  }
}

// The texture key for a panel of this size, composing it on first use. Null when
// the source art is missing, the size is empty or the texture cannot be built.
export function panelTexture(scene, { width, height, color = PANEL_COLOR }) {
  if (!hasPanelFrame(scene) || !(width > 0) || !(height > 0)) return null;
  const { textures } = scene;
  const key = panelTextureKey(width, height, color);
  let cache = caches.get(textures);
  if (!cache) {
    cache = new Map();
    caches.set(textures, cache);
  }
  try {
    if (!textures.exists(key)) compose(textures, key, width, height, color);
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

// Draws the frame over the rectangle `{ x, y, w, h }`. Returns the image, or null
// (nothing drawn) when the art is missing.
export function addPanelFrame(scene, { x, y, w, h }, depth = -9) {
  const key = panelTexture(scene, { width: w, height: h });
  if (!key) return null;
  const image = scene.add.image(x, y, key).setOrigin(0).setDepth(depth);
  const users = caches.get(scene.textures).get(key);
  users.add(image);
  image.once('destroy', () => users.delete(image));
  return image;
}
