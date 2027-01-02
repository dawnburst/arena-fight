// Pure geometry helpers for boss powers (no Phaser dependency, unit-testable).

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

// Pick the centre of a gravity well. Open-field case: a single random draw,
// exactly spawnDist from the player (same as the original behaviour). Near
// edges/corners, redraw until the unclamped point lies inside the margin box,
// so the well is never clamped back on top of the player. If every try fails,
// fall back to the clamped candidate farthest from the player (at least
// minDist away on any real arena).
export function pickGravityWellCenter({
  px,
  py,
  arenaW,
  arenaH,
  spawnDist,
  margin,
  random = Math.random,
  minDist = 90,
  tries = 12,
}) {
  const minX = margin;
  const maxX = arenaW - margin;
  const minY = margin;
  const maxY = arenaH - margin;
  for (let i = 0; i < tries; i++) {
    const angle = random() * Math.PI * 2;
    const x = px + Math.cos(angle) * spawnDist;
    const y = py + Math.sin(angle) * spawnDist;
    const inside = x >= minX && x <= maxX && y >= minY && y <= maxY;
    if (inside && Math.hypot(x - px, y - py) >= minDist) return { x, y };
  }
  let best = { x: clamp(px, minX, maxX), y: clamp(py, minY, maxY) };
  let bestD = -1;
  const steps = 64;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const x = clamp(px + Math.cos(a) * spawnDist, minX, maxX);
    const y = clamp(py + Math.sin(a) * spawnDist, minY, maxY);
    const d = Math.hypot(x - px, y - py);
    if (d > bestD) {
      best = { x, y };
      bestD = d;
    }
  }
  return best;
}

// A boss charge ends early once its centre reaches the arena edge, so the
// slam lands in view instead of off-screen. Returns null while the centre is
// inside [pad, arenaW - pad] x [pad, arenaH - pad], else the clamped centre.
export function chargeStop({ x, y, arenaW, arenaH, pad }) {
  const cx = clamp(x, pad, arenaW - pad);
  const cy = clamp(y, pad, arenaH - pad);
  return cx === x && cy === y ? null : { x: cx, y: cy };
}

// Harness damage-timeline label for a boss (AF-0294). Order: charge, windup,
// intro, phaseChange, drift. `intro` is the entrance: `inIntro` is set at spawn
// and cleared once the `phaseChangingUntil` window has passed or a real phase
// change starts, so no second deadline is stored. Read-only.
export function bossStateLabel(boss, now) {
  if (now < boss.chargeEndsAt) return 'charge';
  if (boss.chargeWindupUntil > 0) return 'windup';
  if (now < boss.phaseChangingUntil) return boss.inIntro ? 'intro' : 'phaseChange';
  return 'drift';
}
