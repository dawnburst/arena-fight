import { CFG } from './config.js';

// Max HP of the boss at a tier (tier = wave / CFG.boss.everyNWaves), shield excluded.
export const bossMaxHp = (tier) => CFG.boss.baseHp + CFG.boss.hpPerTier * (tier - 1);
