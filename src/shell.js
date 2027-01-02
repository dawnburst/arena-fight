// Bouncing shell casings (AF-0367). Pure planning and per-frame maths; the scene
// (GameScene.ejectShell / updateShells) owns the pooled rectangles.
//
// Rules this file keeps:
//  - One casing per trigger pull: the scene calls `ejectsShell` once per pull, never per
//    pellet, and only for weapons listed in CFG.shell.weapons (no sniper laser, beam,
//    plasma or boomerang).
//  - Nothing calls Math.random or Phaser's RND. The throw is a local hash of the position
//    and a per-scene counter (hashSeed/makeJitter from explosion.js).
//  - No clock: the scene adds the frame delta to the age and steps the motion by it.
//  - Motion is 2.5D: a floor position (x, y) and a height z. The drawn y is y - z.
import { CFG } from './config.js';
import { hashSeed, makeJitter } from './explosion.js';

export function ejectsShell(weaponId, cfg = CFG.shell) {
  return cfg.weapons.includes(weaponId);
}

// Live casings allowed at once, after Low and reduce.
export function shellCap({ low = false, reduced = false } = {}, cfg = CFG.shell) {
  let cap = cfg.maxShells;
  if (reduced) cap = Math.min(cap, cfg.reduced.maxShells);
  if (low) cap = Math.min(cap, cfg.low.maxShells);
  return cap;
}

const between = (rnd, [lo, hi]) => lo + (hi - lo) * rnd();

// The throw: start state and look of one casing. Same input, same output.
export function planShell(
  { weaponId, x, y, aim, serial = 0, low = false, reduced = false },
  cfg = CFG.shell,
) {
  const rnd = makeJitter(hashSeed(x, y, serial));
  const e = cfg.eject;
  const a = aim + ((e.angleDeg + (rnd() * 2 - 1) * e.angleJitterDeg) * Math.PI) / 180;
  const speed = between(rnd, e.speed);
  const lift = between(rnd, e.lift);
  const spin = between(rnd, cfg.spin) * (rnd() < 0.5 ? -1 : 1);
  const rot0 = rnd() * Math.PI * 2;
  const scale = cfg.sizeScale[weaponId] ?? 1;
  const life = low ? cfg.low : cfg;
  return {
    x: x + Math.cos(aim) * e.muzzle,
    y: y + e.floorOffsetY + Math.sin(aim) * e.muzzle * 0.5,
    z: e.height,
    vx: Math.cos(a) * speed,
    vy: Math.sin(a) * speed * 0.7, // the floor is seen at an angle
    vz: lift,
    rot: rot0,
    spin: reduced ? 0 : spin,
    hop: !reduced,
    w: Math.round(cfg.width * scale),
    h: Math.round(cfg.height * scale),
    color: cfg.color,
    edgeColor: cfg.edgeColor,
    alpha: cfg.alpha,
    lifeMs: life.lifeMs,
    fadeMs: life.fadeMs,
  };
}

// Advance a casing (a plain {x,y,z,vx,vy,vz,rot,spin,hop,age,bounces,rest}) by `dtMs`
// of frame time. `bounds` is {minX, maxX, minY, maxY} for the floor position. A long
// frame is split into steps of at most maxStepMs. Mutates and returns the state.
export function stepShell(s, dtMs, bounds, cfg = CFG.shell) {
  s.age += dtMs;
  let left = dtMs;
  while (left > 0 && !s.rest) {
    const ms = Math.min(left, cfg.maxStepMs);
    left -= ms;
    const dt = ms / 1000;
    s.vz -= cfg.gravity * dt;
    s.z += s.vz * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.rot += s.spin * dt;
    if (s.x < bounds.minX || s.x > bounds.maxX) {
      s.x = Math.min(bounds.maxX, Math.max(bounds.minX, s.x));
      s.vx = -s.vx * 0.5;
    }
    if (s.y < bounds.minY || s.y > bounds.maxY) {
      s.y = Math.min(bounds.maxY, Math.max(bounds.minY, s.y));
      s.vy = -s.vy * 0.5;
    }
    if (s.z <= 0) {
      s.z = 0;
      const impact = -s.vz;
      if (!s.hop || impact < cfg.settleSpeed) {
        s.vx = s.vy = s.vz = s.spin = 0;
        s.rest = true;
      } else {
        s.bounces += 1;
        s.vz = impact * cfg.bounce;
        s.vx *= cfg.groundFriction;
        s.vy *= cfg.groundFriction;
        s.spin *= 0.5;
      }
    }
  }
  return s;
}

// A fresh motion state from a plan.
export function shellState(plan) {
  return {
    x: plan.x,
    y: plan.y,
    z: plan.z,
    vx: plan.vx,
    vy: plan.vy,
    vz: plan.vz,
    rot: plan.rot,
    spin: plan.spin,
    hop: plan.hop,
    age: 0,
    bounces: 0,
    rest: false,
  };
}

// Alpha `ageMs` into a casing's life: full, then a linear fade over the last fadeMs.
// Null once it is over.
export function shellAlpha(plan, ageMs) {
  if (ageMs < 0 || ageMs >= plan.lifeMs) return null;
  const left = plan.lifeMs - ageMs;
  return plan.alpha * Math.min(1, left / plan.fadeMs);
}
