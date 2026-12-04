// Fighter-bot hunt trigger (AF-0030). `runtime.js` is serialized into the game
// page and cannot import, so it mirrors this logic inline; keep them in sync.
// Hunting drops only the enemy push-away term and steers toward the nearest
// enemy once the wave is down to a few stragglers none of which come close.

export const HUNT_MAX_ENEMIES = 2;
export const HUNT_AFTER_MS = 8000;

export function shouldHunt({ bossAlive, enemyCount, msSinceEnemyNear }) {
  return (
    !bossAlive &&
    enemyCount >= 1 &&
    enemyCount <= HUNT_MAX_ENEMIES &&
    msSinceEnemyNear >= HUNT_AFTER_MS
  );
}
