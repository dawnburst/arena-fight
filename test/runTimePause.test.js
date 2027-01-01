import { describe, expect, it, vi } from 'vitest';
import GameScene from '../src/scenes/GameScene.js';

// AF-0345: the game-over "Time" is active play, not wall time including pauses.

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
    time: { now: 5000 },
    runStats: { startTime: 5000, killsByType: {}, bosses: 0, longestCombo: 0 },
    freezeStartedAt: null,
    shieldActive: false,
    tempMod: null,
    lastKillAt: 0,
    wave: 1,
    score: 0,
    coinsThisRun: 0,
    demo: false,
    tutorial: false,
    ...over,
  };
  scene.beginFreeze = P.beginFreeze;
  scene.endFreeze = P.endFreeze;
  scene.buildRunSummary = P.buildRunSummary;
  return scene;
}

// Pause menu, touch auto-pause and cheat prompt all go through begin/endFreeze.
function pause(scene, ms) {
  scene.beginFreeze();
  scene.time.now += ms;
  scene.endFreeze();
}

describe('run duration excludes paused time (AF-0345)', () => {
  it('no pause: 20 s of play is 20 s', () => {
    const s = makeScene();
    s.time.now += 20000;
    expect(s.buildRunSummary().durationMs).toBe(20000);
  });

  it('one 60 s pause does not count', () => {
    const s = makeScene();
    s.time.now += 10000;
    pause(s, 60000);
    s.time.now += 10000;
    expect(Math.abs(s.buildRunSummary().durationMs - 20000)).toBeLessThanOrEqual(1000);
  });

  it('two separate pauses do not count', () => {
    const s = makeScene();
    s.time.now += 5000;
    pause(s, 30000);
    s.time.now += 5000;
    pause(s, 45000);
    s.time.now += 10000;
    expect(Math.abs(s.buildRunSummary().durationMs - 20000)).toBeLessThanOrEqual(1000);
  });

  it('a nested freeze (cheat prompt over pause) shifts once', () => {
    const s = makeScene();
    s.time.now += 10000;
    s.beginFreeze();
    s.time.now += 20000;
    s.beginFreeze();
    s.time.now += 20000;
    s.endFreeze();
    s.endFreeze();
    s.time.now += 10000;
    expect(s.buildRunSummary().durationMs).toBe(20000);
  });

  it('is never negative or NaN, and a demo keeps startTime', () => {
    const s = makeScene({ demo: true, runStats: { startTime: 0, killsByType: {} } });
    pause(s, 60000);
    expect(s.runStats.startTime).toBe(0);
    const t = makeScene();
    t.time.now = 0;
    const d = t.buildRunSummary().durationMs;
    expect(Number.isFinite(d)).toBe(true);
    expect(d).toBeGreaterThanOrEqual(0);
  });
});
