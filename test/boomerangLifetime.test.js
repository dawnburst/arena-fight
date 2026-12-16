import { describe, expect, it, vi } from 'vitest';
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

function makeBullet(extra = {}) {
  return {
    x: 100,
    y: 100,
    expiresAt: 1200,
    bulletBornAt: 0,
    isBoomerang: true,
    bulletReturned: false,
    destroyed: false,
    destroy() {
      this.destroyed = true;
    },
    ...extra,
  };
}

function despawn(bullet, time) {
  const scene = { bullets: { getChildren: () => [bullet] }, arenaW: 800, arenaH: 600 };
  GameScene.prototype.despawnExpiredBullets.call(scene, time);
}

describe('boomerang lifetime', () => {
  it('survives the ordinary bullet lifetime while returning', () => {
    const b = makeBullet({ bulletReturned: true });
    despawn(b, 1300);
    expect(b.destroyed).toBe(false);
  });
  it('is destroyed by the hard cap even if never caught', () => {
    const b = makeBullet({ bulletReturned: true });
    despawn(b, 2500);
    expect(b.destroyed).toBe(true);
  });
  it('still expires at the ordinary lifetime if it never started returning', () => {
    const b = makeBullet();
    despawn(b, 1200);
    expect(b.destroyed).toBe(true);
  });
  it('leaves other bullets on the ordinary lifetime and bounds rules', () => {
    const a = makeBullet({ isBoomerang: false, bulletReturned: true });
    despawn(a, 1200);
    expect(a.destroyed).toBe(true);
    const o = makeBullet({ isBoomerang: false, x: 900 });
    despawn(o, 10);
    expect(o.destroyed).toBe(true);
  });
});
