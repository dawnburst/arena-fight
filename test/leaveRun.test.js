import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Save } from '../src/save.js';
import GameScene from '../src/scenes/GameScene.js';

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
    time: { now: 5000, paused: true },
    physics: { resume: vi.fn() },
    tweens: { resumeAll: vi.fn() },
    input: { setDefaultCursor: vi.fn() },
    scene: { start: vi.fn() },
    paused: true,
    gameOver: false,
    leaving: false,
    tutorial: false,
    demo: false,
    cheatPromptActive: true,
    freezeStartedAt: 1,
    wave: 7,
    score: 1234,
    coinsThisRun: 460,
    runStats: {
      startTime: 0,
      killsByType: { grunt: 50, swarmer: 2 },
      bosses: 0,
      longestCombo: 3,
      shotsFired: 10,
      shotsHit: 5,
      bossNoHit: false,
    },
    cancelSlowMo: () => {},
    ...over,
  };
  for (const m of ['leaveRun', 'restartRun', 'exitToMainMenu', 'finalizeRun', 'buildRunSummary']) {
    scene[m] = P[m];
  }
  return scene;
}

describe('leaving a run (restart / quit)', () => {
  beforeEach(() => {
    localStorage.clear();
    Save._clearCache();
  });

  it('RESTART records the run once and restarts GameScene', () => {
    const s = makeScene();
    const walletBefore = Save.get().wallet;
    s.restartRun();
    const st = Save.get().stats;
    expect(st.runsPlayed).toBe(1);
    expect(st.totalKills).toBe(52);
    expect(st.totalCoinsEarned).toBe(460);
    expect(st.bestWave).toBe(7);
    expect(st.bestScore).toBe(1234);
    expect(Save.get().wallet).toBe(walletBefore);
    expect(s.scene.start).toHaveBeenCalledWith('GameScene');
  });

  it('QUIT records once and goes to the menu', () => {
    const s = makeScene();
    s.exitToMainMenu();
    expect(Save.get().stats.runsPlayed).toBe(1);
    expect(s.scene.start).toHaveBeenCalledWith('MainMenuScene', { gameOver: false });
  });

  it.each([
    ['exitToMainMenu', 'exitToMainMenu'],
    ['restartRun', 'restartRun'],
    ['restartRun', 'exitToMainMenu'],
    ['exitToMainMenu', 'restartRun'],
  ])('%s then %s in one tick records exactly once', (a, b) => {
    const s = makeScene();
    s[a]();
    s[b]();
    expect(Save.get().stats.runsPlayed).toBe(1);
    expect(Save.get().stats.totalKills).toBe(52);
    expect(s.scene.start).toHaveBeenCalledTimes(1);
  });

  it('records nothing after endGame', () => {
    const s = makeScene({ gameOver: true });
    s.restartRun();
    s.exitToMainMenu();
    expect(Save.get().stats.runsPlayed).toBe(0);
    expect(s.scene.start).not.toHaveBeenCalled();
  });

  it('tutorial writes no stats or wallet, including the finished-ack path', () => {
    const s = makeScene({ tutorial: true });
    const before = JSON.stringify(Save.get());
    s.exitToMainMenu();
    expect(JSON.stringify(Save.get())).toBe(before);
    expect(s.scene.start).toHaveBeenCalledWith('MainMenuScene', { gameOver: false });
  });

  it('create() resets the leaving flag', () => {
    expect(GameScene.prototype.create.toString()).toContain('this.leaving = false');
  });
});
