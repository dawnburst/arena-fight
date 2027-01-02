import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Save } from '../src/save.js';
import GameScene from '../src/scenes/GameScene.js';

vi.mock('phaser', () => {
  class Scene {}
  const stub = { Scene, Math: {}, Display: {}, Utils: {}, Core: { Events: { HIDDEN: 'hidden' } } };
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
    time: { now: 5000, paused: false },
    physics: { resume: vi.fn() },
    input: { setDefaultCursor: vi.fn() },
    tweens: { resumeAll: vi.fn() },
    scene: { start: vi.fn() },
    gameOver: false,
    leaving: false,
    tutorial: false,
    demo: false,
    runId: Save.newRunId(),
    wave: 3,
    score: 100,
    coinsThisRun: 40,
    runStats: {
      startTime: 0,
      killsByType: { grunt: 5 },
      bosses: 0,
      longestCombo: 2,
      shotsFired: 1,
      shotsHit: 1,
      bossNoHit: false,
    },
    cancelSlowMo: () => {},
    ...over,
  };
  for (const m of ['leaveRun', 'exitToMainMenu', 'finalizeRun', 'buildRunSummary', 'flushRun']) {
    scene[m] = P[m];
  }
  return scene;
}

const grow = (s) => {
  s.wave = 12;
  s.score = 900;
  s.coinsThisRun = 100;
  s.runStats.killsByType.grunt = 20;
  s.runStats.bosses = 1;
  s.runStats.longestCombo = 6;
};

describe('Save.recordRun idempotency per run id', () => {
  beforeEach(() => {
    localStorage.clear();
    Save._clearCache();
  });

  it('counts runsPlayed once and applies deltas for repeated records', () => {
    const runId = Save.newRunId();
    const base = { runId, persistCoins: false };
    Save.recordRun({ ...base, wave: 3, score: 100, coinsEarned: 40, kills: 5, bosses: 0 });
    Save.recordRun({ ...base, wave: 12, score: 900, coinsEarned: 100, kills: 20, bosses: 1 });
    const st = Save.get().stats;
    expect(st.runsPlayed).toBe(1);
    expect(st.totalKills).toBe(20);
    expect(st.bossesDefeated).toBe(1);
    expect(st.totalCoinsEarned).toBe(100);
    expect(st.bestWave).toBe(12);
    expect(st.bestScore).toBe(900);
  });

  it('best values stay maxima when a later record is lower', () => {
    const runId = Save.newRunId();
    Save.recordRun({ runId, wave: 9, score: 500, coinsEarned: 0, longestCombo: 8 });
    Save.recordRun({ runId, wave: 4, score: 10, coinsEarned: 0, longestCombo: 1 });
    const st = Save.get().stats;
    expect(st.bestWave).toBe(9);
    expect(st.bestScore).toBe(500);
    expect(st.bestCombo).toBe(8);
  });

  it('credits the wallet only the delta when persistCoins is on', () => {
    const runId = Save.newRunId();
    Save.recordRun({ runId, wave: 1, score: 0, coinsEarned: 30 });
    Save.recordRun({ runId, wave: 1, score: 0, coinsEarned: 50 });
    expect(Save.get().wallet).toBe(50);
  });

  it('separate run ids each count a run; no id keeps the old behaviour', () => {
    Save.recordRun({ runId: Save.newRunId(), wave: 1, score: 0, coinsEarned: 0 });
    Save.recordRun({ runId: Save.newRunId(), wave: 1, score: 0, coinsEarned: 0 });
    Save.recordRun({ wave: 1, score: 0, coinsEarned: 0 });
    Save.recordRun({ wave: 1, score: 0, coinsEarned: 0 });
    expect(Save.get().stats.runsPlayed).toBe(4);
  });

  it('adds no persisted field', () => {
    const before = Object.keys(Save.get()).sort();
    Save.recordRun({ runId: Save.newRunId(), wave: 2, score: 5, coinsEarned: 1 });
    expect(Object.keys(Save.get()).sort()).toEqual(before);
    expect(localStorage.getItem('arenaFight.save.v1')).not.toContain('runId');
  });
});

describe('GameScene flushRun', () => {
  beforeEach(() => {
    localStorage.clear();
    Save._clearCache();
  });

  const clean = () => {
    const s = makeScene();
    grow(s);
    s.exitToMainMenu();
    return Save.get();
  };

  it('flush then die/quit equals a single clean finalize', () => {
    const expected = clean();
    localStorage.clear();
    Save._clearCache();
    const s = makeScene();
    s.flushRun();
    grow(s);
    s.flushRun();
    s.flushRun();
    s.exitToMainMenu();
    const got = Save.get();
    expect(got.stats).toEqual(expected.stats);
    expect(got.wallet).toBe(expected.wallet);
    expect([...got.achievements].sort()).toEqual([...expected.achievements].sort());
  });

  it('a flush alone (then reload) keeps the progress and unlocks achievements', () => {
    const s = makeScene();
    grow(s);
    s.flushRun();
    Save._clearCache();
    const st = Save.get().stats;
    expect(st.runsPlayed).toBe(1);
    expect(st.bestWave).toBe(12);
    expect(st.bossesDefeated).toBe(1);
    expect(Save.get().achievements.some((id) => id.startsWith('boss'))).toBe(true);
  });

  it('never changes the wallet', () => {
    const s = makeScene();
    grow(s);
    const w = Save.get().wallet;
    s.flushRun();
    expect(Save.get().wallet).toBe(w);
  });

  it('writes nothing for tutorial, demo, game over or leaving', () => {
    for (const over of [
      { tutorial: true },
      { demo: true },
      { gameOver: true },
      { leaving: true },
    ]) {
      const s = makeScene(over);
      const before = JSON.stringify(Save.get());
      s.flushRun();
      expect(JSON.stringify(Save.get())).toBe(before);
    }
  });

  it('create() subscribes to hide events and unsubscribes on shutdown', () => {
    const src = GameScene.prototype.create.toString();
    expect(src).toContain('visibilitychange');
    expect(src).toContain('pagehide');
    expect(src).toContain('removeEventListener');
  });
});

describe('game-over reveal after a mid-run flush (AF-0073 follow-up)', () => {
  beforeEach(() => {
    localStorage.clear();
    Save._clearCache();
  });

  function dyingScene() {
    const s = makeScene({
      recordTestEvent: () => {},
      exitBossBackground: () => {},
      destroyBossNameEmblem: () => {},
      destroyBannerArt: () => {},
      playerFrameKey: () => 'k',
      applyPlayerBob: () => {},
      player: {
        facing: 'south',
        sprite: { setTexture: vi.fn(), setFlipX: vi.fn() },
        barrel: { setVisible: vi.fn() },
      },
      physics: { resume: vi.fn(), pause: vi.fn() },
      time: { now: 5000, paused: false, delayedCall: (_ms, fn) => fn() },
    });
    s.endGame = P.endGame;
    return s;
  }
  const payload = (s) => s.scene.start.mock.calls.at(-1)[1].newAchievements;

  it('lists a badge unlocked by the flush exactly once, flushed first', () => {
    const s = dyingScene();
    grow(s);
    s.flushRun();
    const flushed = Save.get().achievements.slice();
    expect(flushed).toContain('wave-climber-1');
    s.endGame();
    const ids = payload(s);
    expect(ids.filter((i) => i === 'wave-climber-1')).toHaveLength(1);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.slice(0, flushed.length)).toEqual(flushed);
  });

  it('does not duplicate ids present in both the flush and the final set', () => {
    const s = dyingScene();
    grow(s);
    s.flushRun();
    s.wave = 30;
    s.flushRun();
    s.endGame();
    const ids = payload(s);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('wave-climber-1');
  });

  it('without a flush the payload is just the final unlocks', () => {
    const s = dyingScene();
    grow(s);
    s.endGame();
    const ids = payload(s);
    expect(ids).toContain('wave-climber-1');
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('leaving a run after a flush still just starts the target scene', () => {
    const s = dyingScene();
    grow(s);
    s.flushRun();
    s.exitToMainMenu();
    expect(s.scene.start).toHaveBeenCalled();
  });
});

// Owner, 2026-12-25 ("merge 421 with the Sharpshooter fix"): an achievement that
// judges the finished run must not unlock on a mid-run flush.
describe('run-end achievements wait for the end of the run', () => {
  beforeEach(() => {
    localStorage.clear();
    Save._clearCache();
  });

  function accurateScene() {
    const s = makeScene({
      recordTestEvent: () => {},
      exitBossBackground: () => {},
      destroyBossNameEmblem: () => {},
      destroyBannerArt: () => {},
      playerFrameKey: () => 'k',
      applyPlayerBob: () => {},
      player: {
        facing: 'south',
        sprite: { setTexture: vi.fn(), setFlipX: vi.fn() },
        barrel: { setVisible: vi.fn() },
      },
      physics: { resume: vi.fn(), pause: vi.fn() },
      time: { now: 5000, paused: false, delayedCall: (_ms, fn) => fn() },
    });
    s.endGame = P.endGame;
    s.runStats.shotsFired = 50;
    s.runStats.shotsHit = 40; // 80 %
    return s;
  }

  it('a flush at 80 % accuracy after 50 shots does not unlock Sharpshooter', () => {
    const s = accurateScene();
    s.flushRun();
    expect(Save.get().achievements).not.toContain('sharpshooter');
    // Achievements that only grow still unlock on the flush.
    expect(Save.get().achievements).toContain('first-blood');
  });

  it('a game over with the same stats does', () => {
    const s = accurateScene();
    s.endGame();
    expect(Save.get().achievements).toContain('sharpshooter');
    expect(s.scene.start.mock.calls.at(-1)[1].newAchievements).toContain('sharpshooter');
  });

  it('a game over after a flush still unlocks and reveals it', () => {
    const s = accurateScene();
    s.flushRun();
    s.endGame();
    expect(Save.get().achievements).toContain('sharpshooter');
    expect(s.scene.start.mock.calls.at(-1)[1].newAchievements).toContain('sharpshooter');
  });

  it('quitting from the pause menu unlocks it too', () => {
    const s = accurateScene();
    s.exitToMainMenu();
    expect(Save.get().achievements).toContain('sharpshooter');
  });
});
