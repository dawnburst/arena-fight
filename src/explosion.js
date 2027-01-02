// Pixel explosions (AF-0364). Pure planning and per-frame maths for the blast FX; the
// scene (GameScene.spawnExplosion / updateExplosions) owns the pooled squares and rings.
// Layers, in the order they read: a hot core, orange fire squares, dark smoke squares,
// a few slow embers, and one or two thin rings.
//
// Rules this file keeps:
//  - Every shape ends inside the radius it is given, so the drawn blast is the real
//    damage area (`blastExtent` is what the unit test checks).
//  - Nothing calls Math.random or Phaser's RND (the e2e seed replaces Math.random, so a
//    decorative draw would move play:smoke). Jitter comes from a small hash of the
//    position and a per-scene counter.
//  - No clock: the scene adds the frame delta to each particle's age. `delayMs` is a
//    negative starting age, not a deadline.
import { CFG } from './config.js';

// 32-bit integer hash of three numbers (FNV-style mix, Math.imul only).
export function hashSeed(a, b, c) {
  let h = 2166136261;
  for (const v of [a, b, c]) {
    h ^= Math.round(v) | 0;
    h = Math.imul(h, 16777619);
    h ^= h >>> 15;
    h = Math.imul(h, 2246822519);
  }
  return h >>> 0;
}

// mulberry32: a tiny seeded generator. Returns a function giving [0, 1).
export function makeJitter(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const between = (rnd, [lo, hi]) => lo + (hi - lo) * rnd();

// How many squares of each layer a blast starts, after Low and reduce scaling.
export function layerCounts(radius, { low = false, reduced = false } = {}, cfg = CFG.explosion) {
  const scale = (low ? cfg.low.fireScale : 1) * (reduced ? cfg.reduced.countScale : 1);
  const count = (n) => Math.max(1, Math.round(n * scale));
  const core = low
    ? 1
    : reduced
      ? Math.max(1, Math.round(cfg.core.count * cfg.reduced.countScale))
      : cfg.core.count;
  const fire = count(radius * cfg.fire.perRadius);
  const smoke =
    low && !cfg.low.smoke
      ? 0
      : Math.round(radius * cfg.smoke.perRadius * (reduced ? cfg.reduced.countScale : 1));
  const embers =
    (low && !cfg.low.embers) || (reduced && !cfg.reduced.embers) ? 0 : cfg.embers.count;
  return { core, fire, smoke, embers };
}

// The full deterministic plan for one blast. `serial` is the scene's blast counter.
// Returns { particles, rings }; every particle has `dirX/dirY` (unit), `reach` (px,
// centre distance at the end of its life), `size` (px), `lifeMs`, `delayMs`, `colors`,
// `alpha`, `layer`. Same input, same output.
export function planExplosion(
  { x, y, radius, serial = 0, low = false, reduced = false, delayMs = 0 },
  cfg = CFG.explosion,
) {
  const rnd = makeJitter(hashSeed(x, y, serial));
  const counts = layerCounts(radius, { low, reduced }, cfg);
  const particles = [];
  const inside = (frac, size) => Math.max(0, Math.min(frac * radius, radius - size / 2));
  const push = (layer, spec) => particles.push({ layer, delayMs, alpha: 1, ...spec });

  for (let i = 0; i < counts.core; i++) {
    const size = Math.max(3, Math.round(radius * cfg.core.sizeFrac * (1 - i * 0.3)));
    const a = rnd() * Math.PI * 2;
    push('core', {
      dirX: Math.cos(a),
      dirY: Math.sin(a),
      reach: inside(0.05 * i, size),
      size,
      lifeMs: cfg.core.lifeMs,
      colors: cfg.core.colors,
      alpha: reduced ? cfg.reduced.coreAlpha : 1,
    });
  }
  const spread = (layer, n, spec) => {
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const size = Math.round(between(rnd, spec.size));
      push(layer, {
        dirX: Math.cos(a),
        dirY: Math.sin(a),
        reach: inside(between(rnd, spec.reach), size),
        size,
        lifeMs: Math.round(between(rnd, spec.lifeMs)),
        colors: spec.colors,
        alpha: spec.alpha ?? 1,
        delayMs: delayMs + (spec.delayMs ?? 0),
      });
    }
  };
  spread('fire', counts.fire, cfg.fire);
  spread('smoke', counts.smoke, cfg.smoke);
  spread('ember', counts.embers, cfg.embers);

  const ringCount = low ? cfg.low.rings : reduced ? cfg.reduced.rings : cfg.rings.length;
  const rings = cfg.rings.slice(0, ringCount).map((r) => ({
    startRadius: Math.min(r.startRadius, radius * r.endFrac),
    endRadius: radius * r.endFrac,
    lifeMs: r.lifeMs,
    width: r.width,
    color: r.color,
    alpha: r.alpha,
    delayMs,
  }));
  return { particles: particles.slice(0, cfg.maxPerBlast), rings };
}

// Where a particle is `ageMs` into its life (negative = still waiting). The path is
// a closed-form ease-out (the same curve as a drag-damped shot), so the result
// does not depend on the frame rate.
export function particleFrame(p, ageMs) {
  if (ageMs < 0 || ageMs >= p.lifeMs) return null;
  const t = ageMs / p.lifeMs;
  const dist = p.reach * (1 - (1 - t) ** 2);
  const stages = p.colors.length;
  const fade = t > 0.75 ? (1 - t) * 4 : 1;
  const size = p.layer === 'core' ? p.size * (1 - t * 0.7) : p.size * (1 - t * 0.4);
  return {
    dx: p.dirX * dist,
    dy: p.dirY * dist,
    size: Math.max(2, Math.round(size)),
    alpha: p.alpha * fade,
    color: Math.min(stages - 1, Math.floor(t * stages)),
  };
}

// Ring radius and alpha `ageMs` in (null outside its life).
export function ringFrameAt(r, ageMs) {
  if (ageMs < 0 || ageMs >= r.lifeMs) return null;
  const t = ageMs / r.lifeMs;
  return {
    radius: r.startRadius + (r.endRadius - r.startRadius) * (1 - (1 - t) ** 2),
    alpha: r.alpha * (1 - t),
  };
}

// The farthest any shape of the plan reaches from the blast centre (px): ring end
// radius, or a square's end distance plus half its size.
export function blastExtent(plan) {
  let far = 0;
  for (const r of plan.rings) far = Math.max(far, r.endRadius + r.width / 2);
  for (const p of plan.particles) far = Math.max(far, p.reach + p.size / 2);
  return far;
}

// Boss death: the main blast plus the configured satellites (each a smaller blast
// offset from the centre and delayed). Offsets are fixed numbers, not random.
export function bossBlasts(x, y, bossRadius, cfg = CFG.explosion) {
  const radius = bossRadius * cfg.bossScale;
  const blasts = [{ x, y, radius, delayMs: 0 }];
  for (const s of cfg.bossSatellites) {
    blasts.push({
      x: x + Math.cos(s.angle) * radius * s.distFrac,
      y: y + Math.sin(s.angle) * radius * s.distFrac,
      radius: radius * s.radiusFrac,
      delayMs: s.delayMs,
    });
  }
  return blasts;
}
