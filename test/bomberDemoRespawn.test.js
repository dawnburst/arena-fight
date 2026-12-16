import { describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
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

function run(demo) {
  const enemy = {
    x: 10,
    y: 20,
    explodingAt: 100,
    body: { setVelocity: vi.fn() },
    setTint: vi.fn(),
    destroy: vi.fn(),
  };
  const scene = {
    demo,
    chasePlayer: () => ({ len: 0 }),
    explodeEnemy: vi.fn(),
    maybeStartNextWave: vi.fn(),
    scheduleDemoRespawn: vi.fn(),
  };
  GameScene.prototype.updateBomber.call(scene, enemy, 0, 0, 200);
  return { scene, enemy };
}

describe('bomber self-detonation', () => {
  it('schedules a demo respawn in the Monsters demo', () => {
    const { scene, enemy } = run(true);
    expect(scene.explodeEnemy).toHaveBeenCalledWith(
      10,
      20,
      CFG.bomber.explosionRadius,
      true,
      enemy,
    );
    expect(enemy.destroy).toHaveBeenCalled();
    expect(scene.scheduleDemoRespawn).toHaveBeenCalledTimes(1);
  });

  it('does not respawn in real play', () => {
    const { scene } = run(false);
    expect(scene.maybeStartNextWave).toHaveBeenCalled();
    expect(scene.scheduleDemoRespawn).not.toHaveBeenCalled();
  });
});
