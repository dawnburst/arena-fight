import { reducedEffects } from './fx.js';

// Hit-stop (AF-0237): a short freeze of the simulation on the big kills. The scene
// owns Phaser; this controller owns the decisions and the timeline so they can be
// tested with a fake host.
//
// The freeze sets the Clock's timeScale to 0 and the Arcade step to a huge scale
// (the slow-mo mechanism: a render-only freeze does not exist in Arcade's loop). It
// lasts `cfg.frames` game updates, counted in step(), never wall-clock, so a seeded
// run does not depend on the machine. The previous scales are saved at the start and
// put back exactly, by step() at the end or by cancel() from any path that takes over
// time (pause, game over, slow-mo, shutdown). Nothing here calls a random function.

const BLOCKERS = [
  'disabled',
  'reduced',
  'demo',
  'tutorial',
  'paused',
  'gameOver',
  'leaving',
  'cheat',
  'slowMo',
];

// True when any guard flag is set.
export function hitStopBlocked(guards = {}) {
  return BLOCKERS.some((key) => guards[key] === true);
}

// host: { getScales() -> { clock, world }, setScales({ clock, world }) }
export function createHitStop({ cfg, host }) {
  let remaining = 0;
  let saved = null;
  let kills = [];
  let lastStartAt = -Infinity;
  const stats = { started: 0, crowdSkips: 0, frozenFrames: 0 };

  function restore() {
    const back = saved;
    remaining = 0;
    saved = null;
    if (!back) return;
    // The clock can already be gone at shutdown; time must never throw there.
    try {
      host.setScales(back);
    } catch {
      // nothing left to restore
    }
  }

  return {
    stats,
    get active() {
      return saved !== null;
    },
    // Every non-demo kill, so the crowd rule sees chains and splash kills too.
    noteKill(now) {
      kills.push(now);
      const cutoff = now - cfg.crowdWindowMs;
      if (kills.length > 64 || kills[0] < cutoff) kills = kills.filter((t) => t >= cutoff);
    },
    // Starts a stop for a big kill when nothing forbids it. `now` is scene time (ms).
    request(kind, now, guards = {}) {
      if (!cfg.enabled || !cfg.kinds.includes(kind)) return false;
      if (hitStopBlocked(guards) || saved !== null) return false;
      if (now - lastStartAt < cfg.cooldownMs) return false;
      const cutoff = now - cfg.crowdWindowMs;
      if (kills.filter((t) => t >= cutoff).length > cfg.crowdKills) {
        stats.crowdSkips += 1;
        return false;
      }
      saved = host.getScales();
      remaining = cfg.frames;
      lastStartAt = now;
      stats.started += 1;
      host.setScales({ clock: 0, world: cfg.freezeWorldScale });
      return true;
    },
    // Once per game update. True while this update is frozen (the caller skips the
    // simulation); the last frozen update restores the scales.
    step() {
      if (saved === null) return false;
      remaining -= 1;
      stats.frozenFrames += 1;
      if (remaining <= 0) restore();
      return true;
    },
    // Puts time back now. Safe to call any number of times, on any path.
    cancel() {
      restore();
    },
  };
}

// The scene's state as guard flags.
export function hitStopGuards(scene) {
  return {
    reduced: reducedEffects(),
    demo: !!scene.demo,
    tutorial: !!scene.tutorial,
    paused: !!scene.paused,
    gameOver: !!scene.gameOver,
    leaving: !!scene.leaving,
    cheat: !!scene.cheatPromptActive,
    slowMo: !!scene.slowMoActive,
  };
}

// Asks the scene's controller for a stop (a no-op for a scene without one).
export function requestHitStop(scene, kind) {
  return scene.hitStop?.request(kind, scene.time.now, hitStopGuards(scene)) ?? false;
}
