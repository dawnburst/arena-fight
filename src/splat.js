// Colour splats (AF-0366). Pure planning for the floor paint left where an enemy dies;
// the scene (GameScene.spawnSplat / updateSplats) owns the pooled Graphics.
//
// Rules this file keeps:
//  - One flat colour per enemy type, never a red hue, and never close to a hazard or
//    telegraph colour (`splatColorIssues` is what the unit test runs over every type).
//  - The shape is a cluster of flat squares (plus-shaped lumps and small drops): it is
//    not a round disc with a ring like the poison puddle or the boss dot field.
//  - Nothing calls Math.random or Phaser's RND (decoration must not move play:smoke).
//    Jitter is the hash of the position and a per-scene counter, shared with explosion.js.
//  - No clock: the scene adds the frame delta to each splat's age.
import { CFG } from './config.js';
import { hashSeed, makeJitter } from './explosion.js';

const channels = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

// "Redmean" colour distance: a cheap weighted RGB distance that tracks how different
// two colours look (0 = same, about 765 = black against white).
export function colorDistance(a, b) {
  const [r1, g1, b1] = channels(a);
  const [r2, g2, b2] = channels(b);
  const rm = (r1 + r2) / 2;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
}

// Hue in degrees [0, 360) and saturation/value in [0, 1].
export function hsv(color) {
  const [r, g, b] = channels(color).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

// Blood reds and their orange/crimson neighbours: a saturated colour between these hues.
export function isRedLike(color) {
  const { h, s, v } = hsv(color);
  return s > 0.35 && v > 0.25 && (h < 40 || h > 345);
}

export function splatColor(type, cfg = CFG.splat) {
  return cfg.colors[type] ?? cfg.defaultColor;
}

export function splatRadius(type, cfg = CFG.splat) {
  return cfg.radii[type] ?? cfg.defaultRadius;
}

// Everything wrong with a colour: red-like, or nearer than minHazardDistance to a
// hazard colour (the messages name which). An empty list means it is fine.
export function splatColorIssues(color, cfg = CFG.splat) {
  const issues = [];
  if (isRedLike(color)) issues.push('red-like');
  for (const [name, hazard] of Object.entries(cfg.hazardColors)) {
    if (colorDistance(color, hazard) < cfg.minHazardDistance) issues.push(`near ${name}`);
  }
  return issues;
}

// Live splats allowed at once, after Low and reduce.
export function splatCap({ low = false, reduced = false } = {}, cfg = CFG.splat) {
  let cap = cfg.maxSplats;
  if (reduced) cap = Math.min(cap, cfg.reduced.maxSplats);
  if (low) cap = Math.min(cap, cfg.low.maxSplats);
  return cap;
}

// The whole look of one splat: absolute squares (`rects`: x, y, w, h), colour, alpha
// and life. `serial` is the scene's splat counter. Same input, same output.
export function planSplat(
  { type, x, y, serial = 0, low = false, reduced = false },
  cfg = CFG.splat,
) {
  const rnd = makeJitter(hashSeed(x, y, serial));
  const radius = splatRadius(type, cfg);
  const lumps = low ? cfg.low.lumps : cfg.lumps;
  const drops = low ? cfg.low.drops : cfg.drops;
  const rects = [];
  for (let i = 0; i < lumps; i++) {
    const a = rnd() * Math.PI * 2;
    // The first lump sits on the centre so the splat always has a body.
    const d = i === 0 ? 0 : rnd() * radius * 0.6;
    const half = Math.round(radius * (0.22 + rnd() * 0.2));
    const cx = Math.round(x + Math.cos(a) * d);
    const cy = Math.round(y + Math.sin(a) * d * 0.8);
    const flat = Math.max(2, Math.round(half * 0.6));
    rects.push({ x: cx - half, y: cy - flat, w: half * 2, h: flat * 2 });
    rects.push({ x: cx - flat, y: cy - half, w: flat * 2, h: half * 2 });
  }
  for (let i = 0; i < drops; i++) {
    const a = rnd() * Math.PI * 2;
    const d = radius * (0.85 + rnd() * 0.15);
    const s = 2 + Math.round(rnd() * 2);
    rects.push({
      x: Math.round(x + Math.cos(a) * d * 0.95) - s / 2,
      y: Math.round(y + Math.sin(a) * d * 0.8) - s / 2,
      w: s,
      h: s,
    });
  }
  return {
    color: splatColor(type, cfg),
    alpha: cfg.alpha * (reduced ? cfg.reduced.alphaScale : 1),
    lifeMs: cfg.lifeMs,
    fadeMs: cfg.fadeMs,
    rects,
  };
}

// Alpha `ageMs` into a splat's life: full, then a linear fade over the last fadeMs.
// Null once it is over.
export function splatAlpha(plan, ageMs) {
  if (ageMs < 0 || ageMs >= plan.lifeMs) return null;
  const left = plan.lifeMs - ageMs;
  return plan.alpha * Math.min(1, left / plan.fadeMs);
}

// The farthest any square reaches from the splat centre (px).
export function splatExtent(plan, x, y) {
  let far = 0;
  for (const r of plan.rects) {
    for (const cx of [r.x, r.x + r.w]) {
      for (const cy of [r.y, r.y + r.h]) far = Math.max(far, Math.hypot(cx - x, cy - y));
    }
  }
  return far;
}
