import { describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
import GameScene from '../src/scenes/GameScene.js';

vi.mock('phaser', () => {
  class Scene {}
  const stub = {
    Scene,
    Math: {
      Clamp: (v, a, b) => Math.min(b, Math.max(a, v)),
      Distance: { Between: (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1) },
    },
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

// A boss at the origin with one node straight below it (orbit 58). The bullet is a
// 4 px circle body moving up at 8.67 px per step; (cx, cy) is its centre now.
const boss = { x: 0, y: 0, weakPoints: [{ x: 0, y: 58 }] };
const bullet = (cx, cy, step = 8.67) => ({
  body: {
    halfWidth: 4,
    position: { x: cx - 4, y: cy - 4 },
    prev: { x: cx - 4, y: cy - 4 + step },
  },
});

describe('GameScene.bulletNodeHit (AF-0016)', () => {
  const hit = (b, target = boss) => GameScene.prototype.bulletNodeHit.call({}, b, target);

  it('finds an aligned node on the step the body overlap fires, before the node is in reach', () => {
    // Body overlap fires at 66 + 4 = 70 px from the boss; the node's reach ends at 66.
    const h = hit(bullet(0, 69.5));
    expect(h).not.toBeNull();
    expect(h.y).toBeCloseTo(66, 3); // entry point on the node's circle
  });

  it('misses a node more than hitRadius off the bullet line', () => {
    expect(hit(bullet(CFG.boss.weakPoint.hitRadius + 1, 69.5))).toBeNull();
  });

  it('counts a grazing shot', () => {
    expect(hit(bullet(CFG.boss.weakPoint.hitRadius - 0.5, 69.5))).not.toBeNull();
  });

  it('never reaches a node on the far side of the body', () => {
    expect(hit(bullet(0, 69.5), { x: 0, y: 0, weakPoints: [{ x: 0, y: -58 }] })).toBeNull();
  });

  it('is null without a body or nodes', () => {
    expect(hit({ body: null })).toBeNull();
    expect(hit(bullet(0, 69.5), { x: 0, y: 0, weakPoints: [] })).toBeNull();
  });
});

describe('GameScene.damageBoss verdict (AF-0016)', () => {
  const make = (shieldUp) => {
    const scene = {
      bossHitStats: null,
      bossHitFx: vi.fn(),
      killBoss: vi.fn(),
      bossTryPhaseChange: vi.fn(),
      updateBossBar: vi.fn(),
      bossShieldShatter: vi.fn(),
    };
    const b = { hp: 100, shield: 40, shieldUp, weakPoints: [{ x: 0, y: 58 }] };
    return { scene, b };
  };

  it('a swept weak verdict bypasses the shield at x2.5 even away from the node', () => {
    const { scene, b } = make(true);
    GameScene.prototype.damageBoss.call(scene, b, 0, 70, 1, true);
    expect(b.hp).toBe(100 - CFG.boss.weakPoint.damageMult);
    expect(b.shield).toBe(40);
  });

  it('a non-weak verdict hits the shield even on the node point', () => {
    const { scene, b } = make(true);
    GameScene.prototype.damageBoss.call(scene, b, 0, 58, 1, false);
    expect(b.hp).toBe(100);
    expect(b.shield).toBe(39);
  });

  it('no verdict falls back to the point test', () => {
    const { scene, b } = make(true);
    GameScene.prototype.damageBoss.call(scene, b, 0, 58, 1);
    expect(b.hp).toBe(100 - CFG.boss.weakPoint.damageMult);
  });

  it('the Sniper laser multiplier is lower than the projectile one and sets the marker', () => {
    const wp = CFG.boss.weakPoint;
    expect(wp.laserDamageMult).toBeGreaterThan(1);
    expect(wp.laserDamageMult).toBeLessThan(wp.damageMult);
    const { scene, b } = make(true);
    GameScene.prototype.damageBoss.call(scene, b, 0, 58, 2, true, wp.laserDamageMult);
    expect(b.hp).toBeCloseTo(100 - 2 * wp.laserDamageMult, 9);
    expect(b.shield).toBe(40);
    expect(scene.weakMarkerMult).toBe(wp.laserDamageMult);
  });
});
