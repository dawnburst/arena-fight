// Pure helpers for the hit and kill FX pass (AF-0233). The scene draws; this file
// holds the decisions so they can be unit tested without Phaser. Nothing here
// calls a random function: the seeded harness replaces the global RNG, so a
// decorative draw would move play:smoke.

// Sparks per non-lethal hit: fewer when the arena is crowded.
export function sparkCount(liveEnemies, cfg) {
  return liveEnemies > cfg.crowdThreshold ? cfg.perHitCrowd : cfg.perHit;
}

// Spark directions: the way the hit pushes the enemy (source to enemy) plus fixed
// offsets. A hit from the enemy's own position has no direction and uses 0.
export function sparkAngles(sourceX, sourceY, enemyX, enemyY, count, offsets) {
  const base = Math.atan2(enemyY - sourceY, enemyX - sourceX);
  const angles = [];
  for (let i = 0; i < count; i++) angles.push(base + (offsets[i % offsets.length] ?? 0));
  return angles;
}

// Reuses an inactive pooled object, or grows the pool up to `cap` with `make()`.
// Returns null when the cap is reached, so the effect simply skips.
export function acquire(pool, cap, make) {
  for (const item of pool) {
    if (!item.active) return item;
  }
  if (pool.length >= cap) return null;
  const item = make();
  pool.push(item);
  return item;
}

export const liveCount = (pool) => pool.reduce((n, item) => n + (item.active ? 1 : 0), 0);

// Whether a kill earns the ring: multi-hp, and never the boss (it has its own).
export function isHeavyKill(type, maxHp) {
  return type !== 'boss' && maxHp > 1;
}

// Ring radius and alpha `age` ms into a `life` ms effect.
export function ringFrame(age, life, cfg) {
  const t = Math.min(1, Math.max(0, age / life));
  return {
    radius: cfg.startRadius + (cfg.endRadius - cfg.startRadius) * t,
    alpha: cfg.alpha * (1 - t),
  };
}
