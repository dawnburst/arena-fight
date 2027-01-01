// Pure rules for the rare healing pickup (AF-0239). The scene draws and spawns;
// this file decides when a heart may appear, how much it heals and its outline.
// Nothing here calls a random function: the caller passes the game's own seeded
// `between` (Phaser.Math.Between), so a seeded run stays reproducible.

// One spawn delay (20-25 s), drawn from the injected seeded `between`.
export function rollHealDelay(cfg, between) {
  return between(cfg.spawnDelayMinMs, cfg.spawnDelayMaxMs);
}

// A wave's heart plan, rolled once when the wave starts, always in this order:
// 1) does this wave have a heart (`wavePercent`), 2) only if so, its first delay.
// `dueAt` is game time in ms, null while nothing is pending.
export function rollWaveHeart(cfg, between, nowMs) {
  const enabled = between(1, 100) <= cfg.wavePercent;
  return {
    enabled,
    taken: false,
    ended: false,
    dueAt: enabled ? nowMs + rollHealDelay(cfg, between) : null,
  };
}

// A heart may appear only while the player is below max HP, in a real run (not the
// tutorial, the demo or after death), never two at once, never once one was taken
// in this wave, and never when `maxEnemiesNoHeart` or fewer enemies are left in the
// wave (`enemiesLeft` = alive plus still to spawn, a boss counts as one).
export function canSpawnHeal(
  { hp, maxHp, active, demo, tutorial, gameOver, enemiesLeft = Infinity, taken = false },
  cfg = { maxEnemiesNoHeart: 0 },
) {
  if (demo || tutorial || gameOver || active || taken) return false;
  if (enemiesLeft <= cfg.maxEnemiesNoHeart) return false;
  return hp > 0 && hp < maxHp;
}

// Called every game step. True when a heart should spawn now. If the delay ended
// but a rule says no (full HP, too few enemies), nothing is saved up: a new delay
// is rolled from now.
export function healStep(plan, nowMs, ctx, cfg, between) {
  if (!plan || !plan.enabled || plan.taken || plan.ended || plan.dueAt === null) return false;
  if (nowMs < plan.dueAt) return false;
  if (canSpawnHeal({ ...ctx, taken: plan.taken }, cfg)) {
    plan.dueAt = null;
    return true;
  }
  plan.dueAt = nowMs + rollHealDelay(cfg, between);
  return false;
}

// A heart that was not taken has vanished: it may come again after a new delay.
export function healMissed(plan, nowMs, cfg, between) {
  if (!plan || !plan.enabled || plan.taken || plan.ended) return;
  plan.dueAt = nowMs + rollHealDelay(cfg, between);
}

// The wave's one heart was taken: no more hearts this wave.
export function healTaken(plan) {
  if (!plan) return;
  plan.taken = true;
  plan.dueAt = null;
}

// The wave is over (cleared or replaced): nothing more spawns for it.
export function endHealWave(plan) {
  if (!plan) return;
  plan.ended = true;
  plan.dueAt = null;
}

// Heals `amount`, never above `maxHp` (the current max: a gift's Steel Plate raises
// it, Glass Cannon lowers it). `healed` is what was really added; a player already
// at max gets 0 and the pickup is not wasted by the caller.
export function applyHeal(hp, maxHp, amount) {
  const next = Math.min(maxHp, hp + amount);
  const healed = Math.max(0, next - hp);
  return { hp: hp + healed, healed };
}

// Closed heart outline sampled from the parametric curve, scaled to fit a
// `size` x `size` box with `pad` margin, in texture coordinates (the HP pips and
// the pickup share it, so they read as the same heart).
export function heartPoints(size, pad) {
  const steps = 48;
  const raw = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    raw.push({
      x: 16 * Math.sin(t) ** 3,
      y: -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)),
    });
  }
  const xs = raw.map((p) => p.x);
  const ys = raw.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX;
  const h = Math.max(...ys) - minY;
  const scale = (size - pad * 2) / Math.max(w, h);
  const offX = (size - w * scale) / 2;
  const offY = (size - h * scale) / 2;
  return raw.map((p) => ({ x: offX + (p.x - minX) * scale, y: offY + (p.y - minY) * scale }));
}
