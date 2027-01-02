// Light flashes (AF-0365). Pure rules for the soft additive glow on player shots and
// blasts; the scene (GameScene.spawnLightFlash / updateLightFlashes) owns the pooled
// images and the texture.
//
// Rules this file keeps:
//  - Local, never full screen: a glow is never wider than `maxRadius`.
//  - At most `CFG.lightFlash.maxPerSecond` flashes per second, globally. The window is
//    a rolling list of start times on the scene's own frame clock (the sum of the
//    frame deltas), so it freezes with a pause and is not a `time.now` deadline.
//    Blasts may use every slot, shots only `shotSlots` of them, so a held trigger can
//    never starve a blast.
//  - Nothing calls Math.random. Nothing here is a clock: ages are advanced by frame delta.
import { CFG } from './config.js';

export function createFlashLimiter(cfg = CFG.lightFlash) {
  let starts = [];
  return {
    // `now` is the frame clock in ms. Returns true and records the flash when allowed.
    tryStart(kind, now) {
      starts = starts.filter((t) => now - t < cfg.windowMs);
      const allowed = kind === 'shot' ? cfg.shotSlots : cfg.maxPerSecond;
      if (starts.length >= allowed) return false;
      starts.push(now);
      return true;
    },
    count(now) {
      return starts.filter((t) => now - t < cfg.windowMs).length;
    },
    reset() {
      starts = [];
    },
  };
}

// The look of one flash, or null when it is dropped (Low quality, or a shot while
// effects are reduced). `radius` is the blast radius for a blast, ignored for a shot.
export function planFlash(
  { kind, radius = 0, low = false, reduced = false },
  cfg = CFG.lightFlash,
) {
  if (low) return null;
  if (kind === 'shot') {
    if (reduced) return null;
    return { ...cfg.shot, radius: Math.min(cfg.maxRadius, cfg.shot.radius) };
  }
  const spec = cfg.blast;
  return {
    color: spec.color,
    lifeMs: reduced ? Math.round(spec.lifeMs * cfg.reduced.lifeScale) : spec.lifeMs,
    alpha: spec.alpha * (reduced ? cfg.reduced.alphaScale : 1),
    radius: Math.min(cfg.maxRadius, Math.max(spec.minRadius, radius * spec.radiusScale)),
  };
}

// Strength and size `ageMs` into a flash (null once it is over): a fast ease-out.
export function flashFrame(plan, ageMs) {
  if (ageMs < 0 || ageMs >= plan.lifeMs) return null;
  const t = ageMs / plan.lifeMs;
  return { alpha: plan.alpha * (1 - t) ** 2, scale: 0.8 + 0.2 * t };
}

// Canvas gets the same glow, a little weaker, drawn with 'lighter' (ADD).
export function glowAlpha(alpha, canvas, cfg = CFG.lightFlash) {
  return canvas ? alpha * cfg.canvasAlphaScale : alpha;
}
