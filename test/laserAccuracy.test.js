import { describe, expect, it, vi } from 'vitest';
import { ACHIEVEMENTS_BY_ID } from '../src/achievements.js';
import GameScene from '../src/scenes/GameScene.js';

vi.mock('phaser', () => {
  class Scene {}
  const stub = {
    Scene,
    Math: { Clamp: (v, a, b) => Math.min(b, Math.max(a, v)) },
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

// Player at 0,0 aiming along +x. Enemies at (50 + 20i, ys[i]); dmgs[i] is what
// damageEnemy returns for enemy i.
function setup({ demo = false, ys = [], dmgs = [] } = {}) {
  const enemies = ys.map((y, i) => ({ active: true, x: 50 + i * 20, y, i }));
  const gfx = {
    lineStyle: () => gfx,
    lineBetween: () => gfx,
    setDepth: () => gfx,
    destroy: () => {},
  };
  const scene = {
    demo,
    runStats: { shotsFired: 0, shotsHit: 0 },
    player: { sprite: { x: 0, y: 0 } },
    aimAngle: 0,
    arenaW: 800,
    arenaH: 600,
    weaponDef: { fire: { bulletMods: { damage: 3 } } },
    enemies: { getChildren: () => enemies },
    laserHitBarrels: () => {},
    pointToSegmentDistance: (...a) => GameScene.prototype.pointToSegmentDistance.apply(scene, a),
    damageEnemy: (e) => dmgs[e.i] ?? 0,
    maybeStartNextWave: () => {},
    add: { graphics: () => gfx },
    tweens: { add: () => {} },
  };
  return scene;
}
const fire = (s) => GameScene.prototype.fireLaser.call(s, 0);

describe('laser shots count toward accuracy', () => {
  it('a laser hitting 3 enemies is 1 shot, 1 hit', () => {
    const s = setup({ ys: [0, 0, 0], dmgs: [3, 3, 3] });
    fire(s);
    expect(s.runStats).toEqual({ shotsFired: 1, shotsHit: 1 });
  });
  it('a laser hitting nothing is 1 shot, 0 hits', () => {
    const s = setup({ ys: [300] });
    fire(s);
    expect(s.runStats).toEqual({ shotsFired: 1, shotsHit: 0 });
  });
  it('a laser that deals no damage (absorbed) is a miss', () => {
    const s = setup({ ys: [0], dmgs: [0] });
    fire(s);
    expect(s.runStats).toEqual({ shotsFired: 1, shotsHit: 0 });
  });
  it('demo mode is excluded', () => {
    const s = setup({ demo: true, ys: [0], dmgs: [3] });
    fire(s);
    expect(s.runStats).toEqual({ shotsFired: 0, shotsHit: 0 });
  });
  it('mixed loadouts blend bullets and lasers', () => {
    const s = setup({ ys: [0], dmgs: [3] });
    s.runStats.shotsFired = 40; // 40 bullets, 20 hit
    s.runStats.shotsHit = 20;
    for (let i = 0; i < 10; i++) fire(s);
    expect(s.runStats).toEqual({ shotsFired: 50, shotsHit: 30 });
  });
});

describe('Sharpshooter agrees with its description and the game-over line', () => {
  const a = ACHIEVEMENTS_BY_ID.sharpshooter;
  it('description names lasers and the thresholds the check uses', () => {
    expect(a.description).toMatch(/laser/i);
    expect(a.description).toMatch(/80%/);
    expect(a.description).toMatch(/50/);
  });
  it('unlocks for a perfect 50-laser run', () => {
    expect(a.check({ run: { shotsFired: 50, shotsHit: 50 } })).toBe(true);
  });
});
