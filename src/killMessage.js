// Kill messages for fast kills (AF-0368, owner request OD-038): DOUBLE, TRIPLE,
// AWESOME, UNSTOPPABLE, LEGENDARY. Pure decisions and maths; the scene
// (GameScene.noteKillMessage / updateKillMessage) owns the one Text object.
//
// Trigger: kills in quick succession. A streak counts kills, each kill re-arms a
// window of CFG.killMessage.windowMs; a longer gap starts a new streak at 1. This is
// speed of kills, not the AF-0234 combo (a count that survives a 2.5 s lull).
//
// Rules this file keeps:
//  - No clock and no deadline: the scene adds the frame delta (`advanceStreak`,
//    `messageAlpha`) and the window and lifetime are ages in ms of game time.
//  - Nothing calls Math.random or Phaser's RND.
import { CFG } from './config.js';

export function newStreak() {
  return { count: 0, sinceMs: Number.POSITIVE_INFINITY, shownTier: -1 };
}

// Game time since the last kill. A long frame counts at most cfg.maxStepMs.
export function advanceStreak(streak, dtMs, cfg = CFG.killMessage) {
  streak.sinceMs += Math.min(Math.max(0, dtMs), cfg.maxStepMs);
}

// Index of the highest tier reached by `count` kills, or -1.
export function tierIndexFor(count, tiers = CFG.killMessage.tiers) {
  let index = -1;
  for (let i = 0; i < tiers.length; i++) if (count >= tiers[i].kills) index = i;
  return index;
}

// Registers one kill. Returns the tier index to show now, or -1 when the streak has
// not reached a tier above the one already shown for it (so each tier shows once per
// streak, and a higher tier replaces the lower one).
export function noteKill(streak, cfg = CFG.killMessage) {
  if (streak.sinceMs > cfg.windowMs) {
    streak.count = 0;
    streak.shownTier = -1;
  }
  streak.count += 1;
  streak.sinceMs = 0;
  const index = tierIndexFor(streak.count, cfg.tiers);
  if (index > streak.shownTier) {
    streak.shownTier = index;
    return index;
  }
  return -1;
}

// 1 while the message is held, a linear fall to 0 over fadeMs, then null (gone).
export function messageAlpha(ageMs, cfg = CFG.killMessage) {
  if (ageMs < cfg.holdMs) return 1;
  const t = (ageMs - cfg.holdMs) / cfg.fadeMs;
  return t >= 1 ? null : 1 - t;
}

// Scale pop: from cfg.pop.scale down to 1 over cfg.pop.ms. Always 1 on Low quality
// (decoration) and under Reduce effects (no motion).
export function popScale(ageMs, { low = false, reduced = false } = {}, cfg = CFG.killMessage) {
  if (low || reduced || ageMs >= cfg.pop.ms) return 1;
  const t = Math.max(0, ageMs) / cfg.pop.ms;
  return cfg.pop.scale + (1 - cfg.pop.scale) * t;
}

// Text style of a tier. Low keeps the words, colour and outline (they are the
// information and the legibility) and drops the drop shadow.
export function messageStyle(index, { low = false } = {}, cfg = CFG.killMessage) {
  const tier = cfg.tiers[index];
  return {
    text: tier.text,
    color: tier.color,
    fontSize: `${tier.fontPx}px`,
    stroke: cfg.stroke.color,
    strokeThickness: cfg.stroke.thickness,
    shadow: low ? null : cfg.shadow,
  };
}

// ── Placement ──────────────────────────────────────────────────────────────
// Rects are { x, y, w, h } with a top-left corner; circles { x, y, r }.

export function rectsOverlap(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export function rectHitsCircle(rect, c) {
  const nx = Math.max(rect.x, Math.min(c.x, rect.x + rect.w));
  const ny = Math.max(rect.y, Math.min(c.y, rect.y + rect.h));
  return Math.hypot(c.x - nx, c.y - ny) < c.r;
}

// The centre of each candidate slot on an arena of `w` x `h`: a band below the boss
// bar, its name and the wave banner (upper), and a band above the bottom HUD (lower).
export function slotCenters(w, h, cfg = CFG.killMessage) {
  return [
    { name: 'upper', x: w / 2, y: cfg.upperY },
    { name: 'lower', x: w / 2, y: h - cfg.lowerInset },
  ];
}

// The rect of a `tw` x `th` text centred on a slot, grown by the margin.
export function slotRect(slot, tw, th, margin = CFG.killMessage.margin) {
  return {
    x: slot.x - tw / 2 - margin,
    y: slot.y - th / 2 - margin,
    w: tw + 2 * margin,
    h: th + 2 * margin,
  };
}

export function blocked(rect, { rects = [], circles = [] }) {
  return rects.some((r) => rectsOverlap(rect, r)) || circles.some((c) => rectHitsCircle(rect, c));
}

// The first slot whose rect touches no blocker (the player, the touch controls),
// or the slot with no better alternative (the first) when every one is blocked.
export function pickSlot(w, h, tw, th, blockers, cfg = CFG.killMessage) {
  const slots = slotCenters(w, h, cfg);
  for (const slot of slots) {
    if (!blocked(slotRect(slot, tw, th, cfg.margin), blockers)) return slot;
  }
  return slots[0];
}
