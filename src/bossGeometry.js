// Pure geometry helpers for boss powers (no Phaser dependency, unit-testable).

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

// Pick the centre of a gravity well (current behaviour extracted verbatim from
// GameScene.bossGravityWell: one random angle, then clamp into the arena).
export function pickGravityWellCenter({
  px,
  py,
  arenaW,
  arenaH,
  spawnDist,
  margin,
  random = Math.random,
}) {
  const angle = random() * Math.PI * 2;
  return {
    x: clamp(px + Math.cos(angle) * spawnDist, margin, arenaW - margin),
    y: clamp(py + Math.sin(angle) * spawnDist, margin, arenaH - margin),
  };
}
