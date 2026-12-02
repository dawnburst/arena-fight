// Pure "did the run make progress?" logic for the stuck detector
// (docs/autodev/DESIGN.md §5.3). Kept free of Playwright so it is unit-testable.

// Boss state fields the detector watches: hp, phase, shieldUp, weakPoints and
// the shield pool (a falling shield counts; a rising one never does, and a
// missing value on either side is ignored). Only a real change in the boss's
// own state counts. Bullet hits, player hits, damage taken, pickups and coins
// never count (a shield-immune boss would otherwise mask a genuine stall).
export function bossProgressed(prev, next) {
  if (!prev || !next) return false;
  if (typeof prev.hp === 'number' && typeof next.hp === 'number' && next.hp < prev.hp) return true;
  if (prev.phase !== next.phase) return true;
  if (prev.shieldUp !== next.shieldUp) return true;
  if (typeof prev.weakPoints === 'number' && typeof next.weakPoints === 'number') {
    if (next.weakPoints < prev.weakPoints) return true;
  }
  if (typeof prev.shield === 'number' && typeof next.shield === 'number') {
    if (next.shield < prev.shield) return true;
  }
  return false;
}

export function bossSnapshot(boss) {
  if (!boss) return null;
  return {
    variant: boss.variant,
    hp: boss.hp,
    phase: boss.phase,
    shieldUp: boss.shieldUp,
    weakPoints: boss.weakPoints,
    shield: boss.shield,
  };
}
