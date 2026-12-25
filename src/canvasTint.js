// Tint support for Phaser's Canvas renderer (AF-0225).
//
// Canvas ignores setTint / setTintFill, and the game tints what the player needs
// to read: HP hearts, enemy windup flashes, status colours, locked badges. Images,
// Sprites and Text are drawn through `renderer.batchSprite`, so one wrapper there
// swaps a tinted object's frame for a cached, pre-tinted copy. Call sites do not
// change and the WebGL renderer is never touched.
//
// Not covered: per-corner tints (the top-left colour applies to the whole
// object), cropped objects and particles, which the game does not use, and tinted
// Text, whose canvas is redrawn in place and so cannot be cached. The only tinted
// Text is the glyph of a locked badge whose PNG failed to load.

const CANVAS_RENDERER = 1; // Phaser.CANVAS
const WHITE = 0xffffff;

// About 16 MB of RGBA. A full page of locked 256x256 badges needs under half.
const MAX_CACHE_PIXELS = 4_000_000;

// Keeps 5 bits per channel (0 and 255 stay exact), so tints interpolated from hp
// share cache entries. The error is at most 7 of 255 per channel.
export function quantizeTint(color) {
  const q = (c) => (c & 0xf8) | (c >> 5);
  return (q((color >> 16) & 0xff) << 16) | (q((color >> 8) & 0xff) << 8) | q(color & 0xff);
}

// Applies a tint to RGBA bytes in place, as the WebGL pipeline does: multiply the
// colour channels, or replace them when `fill`. Alpha is left as it is.
export function tintPixels(data, color, fill = false) {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = fill ? r : Math.round((data[i] * r) / 255);
    data[i + 1] = fill ? g : Math.round((data[i + 1] * g) / 255);
    data[i + 2] = fill ? b : Math.round((data[i + 2] * b) / 255);
  }
  return data;
}

function domCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// A stand-in for `frame` whose source is a tinted copy of just that frame.
function tintedFrame(frame, color, fill, createCanvas) {
  const { cutWidth: w, cutHeight: h } = frame;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(frame.source.image, frame.cutX, frame.cutY, w, h, 0, 0, w, h);
  const image = ctx.getImageData(0, 0, w, h);
  tintPixels(image.data, color, fill);
  ctx.putImageData(image, 0, 0);
  return {
    canvasData: { x: 0, y: 0 },
    cutWidth: w,
    cutHeight: h,
    x: frame.x,
    y: frame.y,
    realWidth: frame.realWidth,
    realHeight: frame.realHeight,
    customPivot: frame.customPivot,
    source: {
      image: canvas,
      resolution: frame.source.resolution,
      scaleMode: frame.source.scaleMode,
    },
  };
}

// Least-recently-used cache of tinted frames, bounded by total pixels. Entries are
// keyed by the Frame object, so a texture removed and added again under the same
// key never gets the old copy; `forget(textureKey)` also frees its memory.
export function createTintCache({ maxPixels = MAX_CACHE_PIXELS, createCanvas = domCanvas } = {}) {
  const entries = new Map();
  const frameIds = new WeakMap();
  let nextId = 0;
  let pixels = 0;

  const drop = (key, entry) => {
    entries.delete(key);
    pixels -= entry.pixels;
  };

  return {
    get(frame, color, fill) {
      let id = frameIds.get(frame);
      if (id === undefined) {
        nextId += 1;
        id = nextId;
        frameIds.set(frame, id);
      }
      const key = `${id}:${color}:${fill ? 1 : 0}`;
      let entry = entries.get(key);
      if (entry) {
        entries.delete(key); // re-inserted below as the most recently used
      } else {
        entry = {
          frame: tintedFrame(frame, color, fill, createCanvas),
          pixels: frame.cutWidth * frame.cutHeight,
          textureKey: frame.texture?.key,
        };
        pixels += entry.pixels;
      }
      entries.set(key, entry);
      for (const [oldKey, old] of entries) {
        if (pixels <= maxPixels || old === entry) break;
        drop(oldKey, old);
      }
      return entry.frame;
    },
    forget(textureKey) {
      for (const [key, entry] of entries) {
        if (entry.textureKey === textureKey) drop(key, entry);
      }
    },
    get size() {
      return entries.size;
    },
    get pixels() {
      return pixels;
    },
  };
}

// Wraps the Canvas renderer of a booted `game`. Returns the cache, or null for
// any other renderer, which is then left exactly as it was.
export function installCanvasTint(game, options) {
  const { renderer } = game;
  if (renderer?.type !== CANVAS_RENDERER) return null;
  const cache = createTintCache(options);
  const draw = renderer.batchSprite;
  renderer.batchSprite = function (sprite, frame, camera, parentMatrix) {
    let used = frame;
    const tint = sprite.tintTopLeft;
    if (
      tint !== undefined &&
      (tint !== WHITE || sprite.tintFill) &&
      sprite.type !== 'Text' &&
      !sprite.isCropped &&
      frame.cutWidth > 0 &&
      frame.cutHeight > 0
    ) {
      const color = quantizeTint(tint);
      if (color !== WHITE || sprite.tintFill) used = cache.get(frame, color, sprite.tintFill);
    }
    draw.call(this, sprite, used, camera, parentMatrix);
  };
  game.textures?.on('removetexture', (key) => cache.forget(key));
  return cache;
}
