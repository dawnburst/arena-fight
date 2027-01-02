// Walk cycle for the player sprite (AF-0352). Pure helpers, no Phaser: the scene
// owns the phase and feeds it the distance the body actually moved.
//
// The cycle is four poses, one per CFG.walk.poseDistancePx of travel:
//   walk1 -> idle -> walk2 -> idle
// so the legs open and close. Where the art has no usable second step (walk1 and
// walk2 nearly the same, see MIRROR_STEPS) the second step is walk1 drawn flipped.

import { CFG } from './config.js';

export const WALK_SEQUENCE = ['walk1', 'idle', 'walk2', 'idle'];

// Frames where the second step is walk1 mirrored (setFlipX). Only south and north,
// where the character is seen front or back on, so a mirror swaps the leading leg.
// Key: `<skinId>/<direction>` (the default skin is `default`). test/walkLegs.test.js
// derives this set from the pixels and fails when it drifts.
export const MIRROR_STEPS = new Set([
  'default/north',
  'ninja/south',
  'girl/south',
  'knight/south',
  'knight/north',
  'pirate/south',
  'astronaut/south',
]);

export function usesMirrorStep(skinId, direction) {
  return MIRROR_STEPS.has(`${skinId}/${direction}`);
}

// Phase is measured in poses (0..4, wraps). `distancePx` is world px moved this
// update, so the step rate follows the real speed (Stride and similar mods).
export function advanceWalkPhase(phase, distancePx, cfg = CFG.walk) {
  if (!(distancePx > 0)) return phase;
  const next = phase + distancePx / cfg.poseDistancePx;
  return next % WALK_SEQUENCE.length;
}

// Distance the body moved this update. `timeScale` is the scene clock's scale, so
// hit-stop and slow-mo (0 or small) give no travel.
export function walkDistance(vx, vy, deltaMs, timeScale = 1) {
  if (!(deltaMs > 0) || !(timeScale > 0)) return 0;
  return (Math.hypot(vx, vy) * deltaMs * timeScale) / 1000;
}

// The pose to draw for a phase: `{ pose, flipX }`.
export function walkPose(phase, mirror = false) {
  const index = Math.floor(phase) % WALK_SEQUENCE.length;
  const name = WALK_SEQUENCE[index];
  if (mirror && name === 'walk2') return { pose: 'walk1', flipX: true };
  return { pose: name, flipX: false };
}

// Body bob in whole screen px (up is positive): 0 on the open-leg poses, bobPx on
// the passing (legs together) poses. Whole pixels keep the retro art crisp.
export function walkBob(phase, cfg = CFG.walk) {
  const index = Math.floor(phase) % WALK_SEQUENCE.length;
  return WALK_SEQUENCE[index] === 'idle' ? cfg.bobPx : 0;
}
