import { CFG } from './config.js';

// Max HP of the boss at a tier (tier = wave / CFG.boss.everyNWaves), shield excluded.
// Linear (baseHp + hpPerTier per tier) plus a quadratic ramp past hpRampFromTier.
export const bossMaxHp = (tier) => {
  const b = CFG.boss;
  const ramp = Math.max(0, tier - b.hpRampFromTier);
  return b.baseHp + b.hpPerTier * (tier - 1) + b.hpRampPerTier2 * ramp * ramp;
};
