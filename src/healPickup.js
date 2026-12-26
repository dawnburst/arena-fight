// Pure rules for the rare healing pickup (AF-0239). The scene draws and spawns;
// this file decides when a heart may appear, how much it heals and its outline.
// Nothing here calls a random function: the caller passes the game's own seeded
// `between` (Phaser.Math.Between), so a seeded run stays reproducible.

// One spawn interval, drawn once per pickup. The scene keeps nothing else random.
export function rollHealDelay(cfg, between) {
  return between(cfg.spawnDelayMinMs, cfg.spawnDelayMaxMs);
}

// A heart may appear only while the player is below max HP, in a real run
// (not the tutorial, the demo or after death), and never two at once.
export function canSpawnHeal({ hp, maxHp, active, demo, tutorial, gameOver }) {
  if (demo || tutorial || gameOver || active) return false;
  return hp > 0 && hp < maxHp;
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
