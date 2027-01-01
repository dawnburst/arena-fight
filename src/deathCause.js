import { ENEMY_BESTIARY } from './enemies.js';

// Player-facing "what killed you" labels for the game-over screen. Sources are
// the strings GameScene.damagePlayer records in `lastDamageSource`.
const BOSS_POWERS = {
  nova: 'Boss nova',
  beamSweep: 'Beam sweep',
  gravityWell: 'Gravity well',
  dotField: 'Damage field',
  charge: 'Boss charge',
};

// Enemy types created only at runtime (not in ENEMY_BESTIARY). GameScene sets
// `.type` from these so a new one must get a label here.
export const MISSILE_TYPE = 'missile';
export const DECOY_TYPE = 'decoy';
export const SPLITTER_CHILD_TYPE = 'splitter-child';
export const RUNTIME_ENEMY_TYPES = [MISSILE_TYPE, DECOY_TYPE, SPLITTER_CHILD_TYPE];
const RUNTIME_NAMES = {
  [MISSILE_TYPE]: 'Homing missile',
  [DECOY_TYPE]: 'Boss clone',
  [SPLITTER_CHILD_TYPE]: 'Splitter',
};

const ENEMY_NAMES = {
  ...Object.fromEntries(
    ENEMY_BESTIARY.filter((e) => !e.id.startsWith('boss')).map((e) => [e.id, e.name]),
  ),
  ...RUNTIME_NAMES,
};

export function deathCauseLabel(src) {
  if (typeof src !== 'string' || !src) return null;
  const idx = src.indexOf(':');
  if (idx < 0) return null;
  const kind = src.slice(0, idx);
  const rest = src.slice(idx + 1);
  if (kind === 'boss') return BOSS_POWERS[rest] ?? null;
  if (kind === 'explosion') return rest === 'bomber' ? 'Bomber blast' : null;
  if (kind === 'hazard') return rest === 'poison' ? 'Poison puddle' : null;
  if (kind === 'contact') {
    if (rest === 'boss') return 'the boss';
    return ENEMY_NAMES[rest] ?? null;
  }
  if (kind === 'projectile') {
    if (rest === 'boss') return 'Boss fireball';
    if (rest === DECOY_TYPE) return 'Clone fireball';
    return ENEMY_NAMES[rest] ? `${ENEMY_NAMES[rest]} fireball` : null;
  }
  return null;
}
