// Deterministic PRNG for e2e / play-harness runs (docs/autodev/DESIGN.md §5.2).
// Only installed when the page is opened with `?e2e=1&seed=<int>`; real players
// always get the native Math.random.

// mulberry32: tiny, fast, good-enough 32-bit generator. Returns a function that
// yields floats in [0, 1), like Math.random.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Replaces Math.random with a seeded generator. Phaser.Math.Between /
// FloatBetween and all game code read Math.random, so one swap covers the game.
// Returns a restore function (used by unit tests).
export function installSeededRandom(seed, target = Math) {
  const original = target.random;
  target.random = mulberry32(seed);
  return () => {
    target.random = original;
  };
}
