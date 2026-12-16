import { describe, expect, it, vi } from 'vitest';
import GameScene from '../src/scenes/GameScene.js';

vi.mock('phaser', () => {
  class Scene {}
  const PhaserMath = {
    Distance: { Squared: (x1, y1, x2, y2) => (x2 - x1) ** 2 + (y2 - y1) ** 2 },
  };
  const stub = { Scene, Math: PhaserMath, Display: {}, Utils: {} };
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

// Bullet moving +x at speed 100, target straight +y: the new vy equals turn * 100.
function turnFor(delta) {
  const bullet = {
    x: 0,
    y: 0,
    bulletMods: {},
    isHomingSecond: true,
    bulletSpeed: 100,
    body: {
      velocity: { x: 100, y: 0 },
      setVelocity(vx, vy) {
        this.velocity = { x: vx, y: vy };
      },
    },
  };
  const scene = {
    bullets: { getChildren: () => [bullet] },
    enemies: { getChildren: () => [{ x: 0, y: 50 }] },
    nearestEnemy: GameScene.prototype.nearestEnemy,
  };
  GameScene.prototype.updateBullets.call(scene, 0, delta);
  return bullet.body.velocity.y / 100;
}

describe('homing second shot turn rate', () => {
  it('is exactly 0.08 at 60 Hz and faster', () => {
    expect(turnFor(8.33)).toBeCloseTo(0.08, 10);
    expect(turnFor(16)).toBeCloseTo(0.08, 10);
    expect(turnFor(16.667)).toBeCloseTo(0.08, 10);
  });
  it('turns harder on slow frames', () => {
    expect(turnFor(33.333)).toBeCloseTo(1 - 0.92 ** 2, 4);
  });
  it('clamps hitch frames to 50 ms', () => {
    expect(turnFor(500)).toBeCloseTo(turnFor(50), 10);
    expect(turnFor(50)).toBeLessThan(0.25);
  });
});
