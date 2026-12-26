// Pure helpers for the player-hit feedback (AF-0236). The scene draws; this file
// decides which cue a hit earns, where the edge tick sits and how the fatal beat
// unfolds. Nothing here calls a random function (the seeded harness replaces the
// global RNG), and none of it changes damage, invulnerability or timing.

// Which cue a damaging hit earns. `hp` is the HP after the hit. A hit the shield
// absorbs never gets here. A Phoenix revive has its own blast, so it gets none.
export function playerHitCue({ hp, phoenix, demo, tutorial }) {
  if (demo || tutorial) return 'none';
  if (hp > 0) return 'tick';
  return phoenix > 0 ? 'none' : 'fatal';
}

// Four non-overlapping edge strips (top and bottom full width, left and right
// between them). Thickness is capped by `cfg.maxThickness` and by a share of the
// shorter side, so a small canvas stays thin.
export function tickRects(width, height, cfg) {
  const t = Math.max(
    1,
    Math.min(cfg.thickness, cfg.maxThickness, Math.floor(Math.min(width, height) * 0.04)),
  );
  return [
    { x: 0, y: 0, w: width, h: t },
    { x: 0, y: height - t, w: width, h: t },
    { x: 0, y: t, w: t, h: height - 2 * t },
    { x: width - t, y: t, w: t, h: height - 2 * t },
  ];
}

// Tick alpha `age` ms into its life: starts at cfg.alpha, linear to 0.
export function tickFrame(age, cfg) {
  const t = Math.min(1, Math.max(0, age / cfg.lifeMs));
  return { alpha: cfg.alpha * (1 - t) };
}

// Channel-wise blend of two 0xRRGGBB colours.
export function lerpColor(from, to, t) {
  const k = Math.min(1, Math.max(0, t));
  const ch = (shift) => {
    const a = (from >> shift) & 0xff;
    const b = (to >> shift) & 0xff;
    return Math.round(a + (b - a) * k);
  };
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

// The fatal flash and ring `age` ms into the beat: the disc goes white to red and
// fades, the ring grows and fades.
export function fatalFrame(age, cfg) {
  const t = Math.min(1, Math.max(0, age / cfg.durationMs));
  return {
    color: lerpColor(cfg.colorFrom, cfg.colorTo, t),
    flashRadius: cfg.flashStartRadius + (cfg.flashEndRadius - cfg.flashStartRadius) * t,
    flashAlpha: cfg.flashAlpha * (1 - t),
    ringRadius: cfg.ringStartRadius + (cfg.ringEndRadius - cfg.ringStartRadius) * t,
    ringAlpha: cfg.ringAlpha * (1 - t),
  };
}

// The beat must end before the menu starts: strictly inside the endGame delay.
export function fatalBeatFits(cfg) {
  return cfg.fatal.durationMs < cfg.deathDelayMs;
}
