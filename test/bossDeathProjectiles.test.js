import { afterEach, describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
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

function bullet(sourceType) {
  const b = { active: true, sourceType, body: { enable: true } };
  b.destroy = () => {
    b.active = false;
    b.body.enable = false;
  };
  return b;
}

function setup() {
  const children = [bullet('boss'), bullet('boss'), bullet('firecaster'), bullet('sniper')];
  const scene = {
    demo: false,
    wave: 10,
    runStats: { bosses: 0, killsByType: {} },
    recordTestEvent: () => {},
    noteKillMessage: () => {},
    killEnemyScoring: () => {},
    spawnKillBurst: () => {},
    payBossReward: () => {},
    bossDeathBurst: () => {},
    spawnBossExplosion: () => {},
    clearBossAdds: () => {},
    teardownBossState: vi.fn(),
    enemyProjectiles: { getChildren: () => children.filter((c) => c.active) },
  };
  scene.clearBossProjectiles = GameScene.prototype.clearBossProjectiles;
  return { scene, children };
}

describe('boss death clears in-flight enemy projectiles (AF-0138)', () => {
  const orig = CFG.boss.clearAddsOnBossDeath;
  afterEach(() => {
    CFG.boss.clearAddsOnBossDeath = orig;
    vi.restoreAllMocks();
  });

  it('clears every enemy projectile when clearAddsOnBossDeath is true', () => {
    vi.spyOn(Save, 'setCheckpointWave').mockImplementation(() => {});
    CFG.boss.clearAddsOnBossDeath = true;
    const { scene, children } = setup();
    GameScene.prototype.onEnemyKilled.call(scene, 'boss', 100, 100);
    expect(children.filter((c) => c.active && c.body.enable)).toHaveLength(0);
  });

  it('clears only boss bullets when clearAddsOnBossDeath is false', () => {
    vi.spyOn(Save, 'setCheckpointWave').mockImplementation(() => {});
    CFG.boss.clearAddsOnBossDeath = false;
    const { scene, children } = setup();
    GameScene.prototype.onEnemyKilled.call(scene, 'boss', 100, 100);
    expect(children.filter((c) => c.sourceType === 'boss').every((c) => !c.active)).toBe(true);
    const kept = children.filter((c) => c.sourceType !== 'boss');
    expect(kept).toHaveLength(2);
    expect(kept.every((c) => c.active && c.body.enable)).toBe(true);
  });
});
