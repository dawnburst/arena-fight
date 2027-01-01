// Pure helpers for combo and coin feedback (AF-0234). The scene plays and draws;
// this file holds the decisions so they can be unit tested without Phaser.
// Nothing here calls a random function: the seeded harness replaces the global
// RNG, so a decorative draw would move play:smoke.

// Index of `combo` in the milestone list, or -1.
export function milestoneIndex(combo, steps) {
  return steps.indexOf(combo);
}

// What a combo step up to `combo` should do. Up to `cap` every step plays, at
// most once per `cfg.sfxMinGapMs`; above it only milestones play. A milestone
// always plays (never held back by the gap), at a higher pitch than the last,
// and pops the HUD text. `rate` is 1 for a plain step.
export function comboSfxPlan({ combo, now, lastPlayedAt, cap, cfg }) {
  const index = milestoneIndex(combo, cfg.steps);
  if (index >= 0) {
    return { play: true, pop: true, rate: cfg.rateBase + cfg.rateStep * index };
  }
  const play = combo <= cap && now - lastPlayedAt >= cfg.sfxMinGapMs;
  return { play, pop: false, rate: 1 };
}

// Coin pickup pitch. `state` is { step, lastAt }; a pickup within `windowMs` of
// the previous one raises the step by one, a longer gap starts again at step 0.
// The rate climbs `stepRate` per step and never passes `maxRate`.
export function coinChain(state, now, cfg) {
  const chained = now - state.lastAt <= cfg.windowMs;
  const step = chained ? state.step + 1 : 0;
  const rate = Math.min(cfg.maxRate, 1 + step * cfg.stepRate);
  return { step, lastAt: now, rate };
}

// HUD combo text alpha (AF-0271). 1 at x1 or while more than `cfg.fadeMs` is left
// before the combo resets; in the last `fadeMs` it falls linearly to `cfg.fadeMinAlpha`
// at 0 ms. Pure: the scene supplies the freeze-safe time left.
export function comboHudAlpha(msLeft, combo, cfg) {
  if (combo <= 1 || !(cfg.fadeMs > 0) || msLeft >= cfg.fadeMs) return 1;
  const t = Math.max(0, msLeft) / cfg.fadeMs;
  return cfg.fadeMinAlpha + (1 - cfg.fadeMinAlpha) * t;
}
