// Super power (AF-0370): a run-local bar filled by kills and a lightning storm that
// strikes the enemies around the player. Pure planning and maths; GameScene owns the bar
// HUD, the queue of pending bolts and the pooled Graphics.
//
// Rules this file keeps:
//  - Nothing calls Math.random or Phaser's RND (the e2e seed replaces Math.random, so a
//    decorative draw would move play:smoke). Targets are the nearest enemies (ties broken
//    by list order) and the bolt's shape is a local hash of the position and a per-scene
//    counter (hashSeed/makeJitter from explosion.js).
//  - No clock: the scene adds the frame delta to each bolt's age. `delayMs` is a negative
//    starting age (the stagger), not a deadline.
//  - Bosses take a flat, capped amount, never the weak-point multiplier.
import { CFG } from './config.js';
import { hashSeed, makeJitter } from './explosion.js';

const NOT_TARGETS = ['decoy', 'missile']; // boss clones and homing shots take no storm damage

// The bar after one more kill, clamped at full.
export function addKill(kills, cfg = CFG.superPower) {
  return Math.min(cfg.killsToFill, kills + 1);
}

export function isFull(kills, cfg = CFG.superPower) {
  return kills >= cfg.killsToFill;
}

// 0..1 for the HUD fill.
export function fillFraction(kills, cfg = CFG.superPower) {
  return Math.max(0, Math.min(1, kills / cfg.killsToFill));
}

// The enemies a release strikes: live, inside the radius of the player (a boss counts its
// own body radius too), nearest first, at most maxTargets. A boss in range is always
// included (first), so a crowd of adds cannot push it out of the list. Same input, same
// output.
export function pickTargets(player, enemies, cfg = CFG.superPower) {
  const list = [];
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.active || e.visible === false || e.dying || NOT_TARGETS.includes(e.type)) continue;
    if (e.hp !== undefined && e.hp <= 0) continue;
    const reach = cfg.radius + (e.type === 'boss' ? CFG.boss.radius : 0);
    const dx = e.x - player.x;
    const dy = e.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d > reach) continue;
    list.push({ e, d, i });
  }
  list.sort((a, b) => a.d - b.d || a.i - b.i);
  const picked = list.slice(0, cfg.maxTargets);
  const boss = list.find((t) => t.e.type === 'boss');
  if (boss && !picked.includes(boss)) picked[picked.length - 1] = boss;
  return picked.map((t) => t.e);
}

// Negative starting age of the n-th bolt (0-based): it strikes when age reaches 0.
export function boltDelay(n, cfg = CFG.superPower) {
  return -n * cfg.staggerMs;
}

// Damage of one bolt on one enemy. Bosses: a flat amount, and none after `maxBolts`.
export function boltDamage(type, boltsSoFar, cfg = CFG.superPower) {
  if (type !== 'boss') return cfg.damage;
  return boltsSoFar < cfg.boss.maxBolts ? cfg.boss.damage : 0;
}

// Most a storm can do to one boss.
export function bossCap(cfg = CFG.superPower) {
  return cfg.boss.damage * cfg.boss.maxBolts;
}

// Live bolts allowed on screen, after Low.
export function boltCap({ low = false } = {}, cfg = CFG.superPower) {
  return low ? Math.min(cfg.bolt.maxBolts, cfg.low.maxBolts) : cfg.bolt.maxBolts;
}

export function boltLife({ reduced = false } = {}, cfg = CFG.superPower) {
  return cfg.bolt.lifeMs * (reduced ? cfg.reduced.lifeScale : 1);
}

// The squares of one bolt from the sky down to (x, y): an optional wide edge, a pale core
// and a small plus at the impact. `rects` are in world px; the scene draws them once.
export function planBolt({ x, y, serial, low = false, reduced = false }, cfg = CFG.superPower) {
  const b = cfg.bolt;
  const rnd = makeJitter(hashSeed(x, y, serial));
  const topY = Math.max(0, y - b.top);
  const startX = x + (rnd() * 2 - 1) * b.sway * 2;
  const points = [{ x: startX, y: topY }];
  for (let s = 1; s < b.segments; s++) {
    const t = s / b.segments;
    const px = startX + (x - startX) * t + (rnd() * 2 - 1) * b.sway;
    points.push({ x: px, y: topY + (y - topY) * t });
  }
  points.push({ x, y });
  const edge = [];
  const core = [];
  const edgeOn = !(low && !cfg.low.edge);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const c = points[i];
    const len = Math.max(1, Math.hypot(c.x - a.x, c.y - a.y));
    const n = Math.max(1, Math.round(len / b.step));
    for (let k = 0; k <= n; k++) {
      const px = Math.round(a.x + ((c.x - a.x) * k) / n);
      const py = Math.round(a.y + ((c.y - a.y) * k) / n);
      if (edgeOn) edge.push({ x: px - 4, y: py - 4, w: 8, h: 8 });
      core.push({ x: px - 2, y: py - 2, w: 4, h: 4 });
    }
  }
  const impact = [];
  if (!(reduced && !cfg.reduced.impact)) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    impact.push({ x: ix - 6, y: iy - 2, w: 12, h: 4 }, { x: ix - 2, y: iy - 6, w: 4, h: 12 });
  }
  return {
    points,
    edge,
    core,
    impact,
    edgeColor: cfg.edgeColor,
    coreColor: cfg.color,
    lifeMs: boltLife({ reduced }, cfg),
    fadeMs: b.fadeMs,
    alpha: reduced ? cfg.reduced.alpha : 1,
  };
}

// Object alpha at `age` ms (0 = the strike), or null once the bolt is gone. Negative ages
// (not struck yet) are invisible: 0.
export function boltAlpha(plan, age) {
  if (age < 0) return 0;
  if (age >= plan.lifeMs) return null;
  const fadeStart = plan.lifeMs - plan.fadeMs;
  const f = age <= fadeStart ? 1 : 1 - (age - fadeStart) / plan.fadeMs;
  return plan.alpha * Math.max(0, f);
}
