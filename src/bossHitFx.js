// Pure helpers for the boss hit confirmation (AF-0235). The scene draws; this file
// decides which cue a hit earns, how many marker texts may live and when, and where
// the text sits. Nothing here calls a random function (the seeded harness replaces
// the global RNG), and none of it changes boss damage, shield or phase numbers.

// Which cues one hit on the boss earns. A weak hit gets the ring and the marker.
// A body hit with the shield down gets the pain ellipse. A shielded non-weak hit
// gets neither (the shield has its own colour and sound).
export function bossHitCues({ hitWeak, shieldUp }) {
  if (hitWeak) return { pain: false, ring: true, marker: true };
  if (shieldUp) return { pain: false, ring: false, marker: false };
  return { pain: true, ring: false, marker: false };
}

// Live marker texts allowed: fewer on Low quality, where only the text stays.
export function markerCap(low, cfg) {
  return low ? cfg.marker.lowMax : cfg.marker.max;
}

// At most one marker per `minGapMs`.
export function markerAllowed(now, lastAt, cfg) {
  return now - lastAt >= cfg.marker.minGapMs;
}

// The marker label, built from the live weak-point multiplier (never hard-coded).
export function markerLabel(damageMult) {
  return `x${damageMult}`;
}

// Where a marker starts: at the hit, kept inside the canvas and below the boss bar
// and its name label, so it never lands on the HUD (the rise is added, so the
// text still clears them at the top of its life).
export function markerPosition(x, y, width, cfg) {
  const m = cfg.marker;
  return {
    x: Math.min(width - m.edgePad, Math.max(m.edgePad, x)),
    y: Math.max(m.minY + m.rise, y - m.offsetY), // minY holds after the rise
  };
}

// Marker rise and fade `age` ms into its life.
export function markerFrame(age, cfg) {
  const t = Math.min(1, Math.max(0, age / cfg.marker.lifeMs));
  return { rise: cfg.marker.rise * t, alpha: 1 - t * t };
}
