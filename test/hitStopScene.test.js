import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
import { createHitStop, requestHitStop } from '../src/hitStop.js';
import { Save } from '../src/save.js';
import GameScene from '../src/scenes/GameScene.js';

// AF-0237: the scene wiring of the hit-stop. Slow-mo, pause, game over and shutdown
// all go through cancelSlowMo()/triggerSlowMo(), and none may leave timeScale at 0.

vi.mock('phaser', () => {
  class Scene {}
  const stub = { Scene, Math: {}, Display: {}, Utils: {} };
  return { default: stub, ...stub };
});
vi.mock('../src/audio.js', () => ({
  enterBossMusic: () => {},
  exitBossMusic: () => {},
  playSfx: () => {},
  preloadMusic: () => {},
  preloadSfx: () => {},
  syncMusic: () => {},
}));
vi.mock('../src/skins.js', () => ({ DEFAULT_SKIN_ID: 'default', getSkin: () => null }));

const P = GameScene.prototype;

function makeScene(over = {}) {
  const scene = {
    time: { now: 1000, timeScale: 1 },
    physics: { world: { timeScale: 1 } },
    cameras: { main: { flash: vi.fn(), shake: vi.fn(), flashEffect: { alpha: 1 } } },
    slowMoTimer: null,
    slowMoActive: false,
    paused: false,
    gameOver: false,
    demo: false,
    tutorial: false,
    cheatPromptActive: false,
    leaving: false,
    ...over,
  };
  scene.hitStop = createHitStop({
    cfg: CFG.hitStop,
    host: {
      getScales: () => ({ clock: scene.time.timeScale, world: scene.physics.world.timeScale }),
      setScales: (s) => {
        scene.time.timeScale = s.clock;
        scene.physics.world.timeScale = s.world;
      },
    },
  });
  scene.cancelSlowMo = P.cancelSlowMo;
  scene.endSlowMo = P.endSlowMo;
  scene.triggerSlowMo = P.triggerSlowMo;
  return scene;
}

describe('scene wiring', () => {
  let s;
  beforeEach(() => {
    localStorage.clear();
    Save._clearCache();
    s = makeScene();
  });

  it('a tank kill freezes the clock and the physics step', () => {
    requestHitStop(s, 'tank');
    expect(s.time.timeScale).toBe(0);
    expect(s.physics.world.timeScale).toBeGreaterThan(1e3);
  });

  it('shutdown (cancelSlowMo) mid-stop puts time back to 1', () => {
    requestHitStop(s, 'tank');
    s.cancelSlowMo();
    expect(s.time.timeScale).toBe(1);
    expect(s.physics.world.timeScale).toBe(1);
  });

  it('shutdown with the clock already torn down does not throw', () => {
    requestHitStop(s, 'tank');
    s.time = null;
    s.physics = null;
    expect(() => s.cancelSlowMo()).not.toThrow();
  });

  it('pause mid-stop restores time (togglePause calls cancelSlowMo first)', () => {
    requestHitStop(s, 'bomber');
    s.cancelSlowMo();
    s.paused = true;
    expect(s.time.timeScale).toBe(1);
    expect(s.hitStop.active).toBe(false);
  });

  it('slow-mo starting mid-stop wins and the stop does not undo it', () => {
    vi.useFakeTimers();
    try {
      requestHitStop(s, 'tank');
      s.triggerSlowMo();
      expect(s.time.timeScale).toBe(CFG.bulletTime.scale);
      expect(s.hitStop.active).toBe(false);
      expect(s.hitStop.step()).toBe(false);
      expect(s.time.timeScale).toBe(CFG.bulletTime.scale);
      vi.advanceTimersByTime(CFG.bulletTime.durationMs + 1);
      expect(s.time.timeScale).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('no stop while slow-mo owns time, on pause, game over, demo or tutorial', () => {
    vi.useFakeTimers();
    try {
      s.triggerSlowMo();
      requestHitStop(s, 'tank');
      expect(s.time.timeScale).toBe(CFG.bulletTime.scale);
      s.cancelSlowMo();
    } finally {
      vi.useRealTimers();
    }
    for (const key of ['paused', 'gameOver', 'demo', 'tutorial', 'leaving']) {
      const t = makeScene({ [key]: true });
      requestHitStop(t, 'tank');
      expect(t.time.timeScale).toBe(1);
    }
  });

  it('Reduce effects turns the stop off and skips the boss slow-mo', () => {
    Save.setReduceEffects(true);
    const t = makeScene();
    requestHitStop(t, 'tank');
    expect(t.time.timeScale).toBe(1);
    t.triggerSlowMo();
    expect(t.time.timeScale).toBe(1);
    expect(t.slowMoActive).toBe(false);
    // the dimmed flash still marks the boss kill
    expect(t.cameras.main.flash).toHaveBeenCalledTimes(1);
  });
});
