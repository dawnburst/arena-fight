import { CFG } from './config.js';

// AF-0318: fire sounds for the seven weapons that used to be silent. Pure helpers;
// GameScene.playWeaponSfx does the playing. Beam and plasma keep their own table
// in GameScene and sniper plays from fireLaser, so they return null here.

// { key, volumeMult, rate, minGapMs } for playSfx(scene, key, volumeMult, rate),
// or null when the weapon has no entry. volumeMult = volume / reference (see
// CFG.weaponSfx), which makes playSfx's laser base volume cancel out.
export function weaponSfxParams(weaponId, table = CFG.weaponSfx) {
  const entry = table.weapons[weaponId];
  if (!entry) return null;
  return {
    key: 'laser',
    volumeMult: entry.volume / table.reference,
    rate: entry.rate,
    minGapMs: entry.minGapMs || 0,
  };
}

// True when a sound may play now, given the time of the last one (-Infinity if none).
export function gapElapsed(lastAt, now, minGapMs) {
  return minGapMs <= 0 || now - lastAt >= minGapMs;
}
