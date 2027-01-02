import { describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
import GameScene from '../src/scenes/GameScene.js';

vi.mock('phaser', () => {
  class Scene {}
  const stub = {
    Scene,
    Math: { Distance: { Between: (x1, y1, x2, y2) => Math.hypot(x1 - x2, y1 - y2) } },
    Display: {},
    Utils: {},
  };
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

function setup(over = {}) {
  return {
    wave: 10,
    score: 0,
    comboMultiplier: 1,
    time: { now: 0 },
    runStats: { bosses: 0, killsByType: {}, longestCombo: 0 },
    bossHitTaken: false,
    boss: { bossTier: 1 },
    recordTestEvent: () => {},
    noteKillMessage: () => {},
    killEnemyScoring: P.killEnemyScoring,
    comboStepFeedback: () => {},
    dropCoinsForKill: () => {},
    spawnKillBurst: () => {},
    spawnSplat: () => {},
    payBossReward: () => {},
    bossDeathBurst: () => {},
    spawnBossExplosion: () => {},
    clearBossAdds: () => {},
    clearBossProjectiles: () => {},
    teardownBossState: () => {},
    playBossDeathAnimation: () => {},
    cleanupEnemyExtras: () => {},
    triggerSlowMo: () => {},
    onEnemyKilled: P.onEnemyKilled,
    ...over,
  };
}

const mkBoss = () => ({ x: 400, y: 200, destroy: () => {} });

describe('boss kill score bonus', () => {
  it('wave-10 boss kill adds 30000 on top of 100 x combo', () => {
    const s = setup({ comboMultiplier: 4 });
    P.killBoss.call(s, mkBoss());
    expect(CFG.boss.scorePerTier).toBe(30000);
    expect(s.score).toBe(100 * 5 + 30000);
  });

  it('wave-20 boss kill adds 60000, not multiplied by combo', () => {
    const s = setup({ wave: 20, comboMultiplier: 9 });
    P.killBoss.call(s, mkBoss());
    expect(s.score).toBe(100 * 10 + 60000);
  });

  it('is paid exactly once when killBoss runs twice on the same boss', () => {
    const s = setup();
    const boss = mkBoss();
    P.killBoss.call(s, boss);
    P.killBoss.call(s, boss);
    expect(s.runStats.bosses).toBe(1);
    expect(s.score).toBe(100 * 2 + 30000);
  });

  it('pays nothing in demo', () => {
    const s = setup({ demo: true, scheduleDemoRespawn: () => {} });
    P.killBoss.call(s, mkBoss());
    expect(s.score).toBe(0);
  });

  it('non-boss kill is unchanged', () => {
    const s = setup({ comboMultiplier: 2 });
    P.onEnemyKilled.call(s, 'swarmer', 10, 10);
    expect(s.score).toBe(300);
  });
});
