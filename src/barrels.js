// Explosive barrels (AF-0369). Pure placement and chain logic; GameScene owns the
// images, the blast (spawnExplosion) and the damage.
//
// Rules this file keeps:
//  - Placement draws from its own generator (a hash of the wave and a run salt), never
//    Math.random or Phaser's RND, so the seeded spawn stream and play:smoke do not move.
//  - The chain has no clock: a fuse is a count of game steps, lowered by stepBarrels().
//  - A barrel is lit at most once and explodes at most once, so a chain can never loop.
import { CFG } from './config.js';
import { hashSeed, makeJitter } from './explosion.js';

// The generator for one wave's layout.
export function barrelRng(wave, salt = 0) {
  return makeJitter(hashSeed(wave, salt, 369));
}

// Where the wave's barrels go. `area` = { w, h }. `player` = { x, y }.
// `occluded(x, y, margin)` (touch controls) is optional. Returns [{ x, y }], at most
// cfg.count; a barrel with no clear spot after cfg.tries is skipped.
export function planBarrels({ wave, salt = 0, area, player, occluded = null }, cfg = CFG.barrel) {
  const rnd = barrelRng(wave, salt);
  const spots = [];
  const m = cfg.edgeMargin;
  const clearOfTouch = (x, y) => !occluded?.(x, y, cfg.bodyRadius);
  const ok = (x, y) =>
    x >= m &&
    x <= area.w - m &&
    y >= m &&
    y <= area.h - m &&
    Math.hypot(x - player.x, y - player.y) >= cfg.playerClear &&
    spots.every((s) => Math.hypot(x - s.x, y - s.y) >= cfg.barrelGap) &&
    clearOfTouch(x, y);
  for (let i = 0; i < cfg.count; i++) {
    const anchor = i % cfg.clusterEvery === cfg.clusterEvery - 1 ? spots[spots.length - 1] : null;
    for (let t = 0; t < cfg.tries; t++) {
      let x;
      let y;
      if (anchor) {
        const a = rnd() * Math.PI * 2;
        const d = cfg.clusterDist[0] + rnd() * (cfg.clusterDist[1] - cfg.clusterDist[0]);
        x = Math.round(anchor.x + Math.cos(a) * d);
        y = Math.round(anchor.y + Math.sin(a) * d);
      } else {
        x = Math.round(m + rnd() * (area.w - 2 * m));
        y = Math.round(m + rnd() * (area.h - 2 * m));
      }
      if (ok(x, y)) {
        spots.push({ x, y });
        break;
      }
    }
  }
  return spots;
}

export function makeBarrel(x, y, cfg = CFG.barrel) {
  return { x, y, hp: cfg.hp, fuse: -1, state: 'idle' };
}

// Lights an idle barrel: it blows after `steps` more steps. Returns true if it lit.
export function lightBarrel(b, steps) {
  if (b.state !== 'idle') return false;
  b.state = 'lit';
  b.fuse = Math.max(1, steps);
  return true;
}

// A player shot reaches the barrel. Returns true if this hit lit it.
export function hitBarrel(b, cfg = CFG.barrel) {
  if (b.state !== 'idle') return false;
  b.hp -= 1;
  return b.hp <= 0 ? lightBarrel(b, cfg.hitFuseSteps) : false;
}

// A blast at (x, y, radius) lights every idle barrel whose centre is inside it.
// Returns the barrels it lit.
export function igniteNear(barrels, x, y, radius, steps) {
  const lit = [];
  for (const b of barrels) {
    if (b.state === 'idle' && Math.hypot(b.x - x, b.y - y) <= radius && lightBarrel(b, steps)) {
      lit.push(b);
    }
  }
  return lit;
}

// One game step: lowers every fuse and returns the barrels that reached zero, now
// marked 'blown'. Barrels lit by the caller afterwards keep their full fuse.
export function stepBarrels(barrels) {
  const due = [];
  for (const b of barrels) {
    if (b.state !== 'lit') continue;
    b.fuse -= 1;
    if (b.fuse <= 0) {
      b.state = 'blown';
      due.push(b);
    }
  }
  return due;
}

// True if segment (x1,y1)-(x2,y2) passes within `r` of (px, py).
export function nearSegment(px, py, x1, y1, x2, y2, r) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy)) <= r;
}

// Damage to one enemy in a blast. The boss takes the capped amount, never more.
export function blastDamage(isBoss, cfg = CFG.barrel) {
  return isBoss ? cfg.bossDamage : cfg.damage;
}
