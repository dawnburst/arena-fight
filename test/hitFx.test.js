import { afterEach, describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
import {
  acquire,
  isHeavyKill,
  liveCount,
  ringFrame,
  sparkAngles,
  sparkCount,
} from '../src/hitFx.js';
import { Save } from '../src/save.js';
import GameScene from '../src/scenes/GameScene.js';

// AF-0233: hit and kill FX. Pure helpers first, then the real scene methods.

vi.mock('phaser', () => {
  class Scene {}
  const Math_ = { FloatBetween: (a, b) => a + Math.random() * (b - a) };
  const stub = { Scene, Math: Math_, Display: {}, Utils: {} };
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

const sparks = CFG.hitFx.sparks;

describe('hit FX helpers', () => {
  it('uses 2 sparks, or 1 in a crowd', () => {
    expect(sparkCount(sparks.crowdThreshold, sparks)).toBe(2);
    expect(sparkCount(sparks.crowdThreshold + 1, sparks)).toBe(1);
  });

  it('derives spark angles from the push direction plus fixed offsets', () => {
    const [a, b] = sparkAngles(0, 0, 10, 0, 2, sparks.offsets);
    expect(a).toBeCloseTo(sparks.offsets[0]);
    expect(b).toBeCloseTo(sparks.offsets[1]);
    const [c] = sparkAngles(0, 0, 0, 10, 1, sparks.offsets);
    expect(c).toBeCloseTo(Math.PI / 2 + sparks.offsets[0]);
    expect(sparkAngles(5, 5, 5, 5, 1, [0])[0]).toBe(0); // no direction
  });

  it('caps the spark limit at the judge limit of 40', () => {
    expect(sparks.maxSparks).toBeLessThanOrEqual(40);
    expect(CFG.hitFx.muzzle.max).toBeLessThanOrEqual(2);
    expect(CFG.hitFx.muzzle.lifeMs).toBeLessThanOrEqual(60);
    expect(CFG.hitFx.ring.lifeMs).toBeLessThanOrEqual(150);
    expect(CFG.hitFx.ring.alpha).toBeLessThanOrEqual(0.5);
  });

  it('reuses inactive objects and stops growing at the cap', () => {
    const pool = [];
    const make = () => ({ active: true });
    const items = [acquire(pool, 2, make), acquire(pool, 2, make)];
    expect(acquire(pool, 2, make)).toBeNull();
    items[0].active = false;
    expect(acquire(pool, 2, make)).toBe(items[0]);
    expect(pool).toHaveLength(2);
    expect(liveCount(pool)).toBe(1); // the reused one is not switched on yet
  });

  it('marks only multi-hp non-boss kills as heavy', () => {
    expect(isHeavyKill('tank', 8)).toBe(true);
    expect(isHeavyKill('swarmer', 1)).toBe(false);
    expect(isHeavyKill('boss', 500)).toBe(false);
  });

  it('expands the ring and fades it out', () => {
    const ring = CFG.hitFx.ring;
    expect(ringFrame(0, ring.lifeMs, ring).radius).toBe(ring.startRadius);
    expect(ringFrame(ring.lifeMs, ring.lifeMs, ring).radius).toBe(ring.endRadius);
    expect(ringFrame(0, ring.lifeMs, ring).alpha).toBe(ring.alpha);
    expect(ringFrame(ring.lifeMs, ring.lifeMs, ring).alpha).toBe(0);
  });
});

function shape() {
  const s = { active: true, visible: true };
  for (const name of [
    'setDepth',
    'setPosition',
    'setFillStyle',
    'setStrokeStyle',
    'setDisplaySize',
    'setAlpha',
    'setRadius',
    'setScale',
  ]) {
    s[name] = () => s;
  }
  s.setActive = (on) => {
    s.active = on;
    return s;
  };
  s.setVisible = (on) => {
    s.visible = on;
    return s;
  };
  s.destroy = vi.fn();
  return s;
}

function makeScene(extra = {}) {
  const made = [];
  const make = () => {
    const s = shape();
    made.push(s);
    return s;
  };
  const scene = {
    add: { rectangle: make, circle: make },
    enemies: { countActive: () => 1 },
    comboMultiplier: 1,
    killShards: [],
    aimAngle: 0,
    player: { sprite: { x: 100, y: 100 } },
    ...extra,
  };
  for (const name of [
    'initHitFx',
    'spawnMuzzleFlash',
    'spawnHitSparks',
    'spawnDeathRing',
    'updateHitFx',
    'destroyHitFx',
    'getKillShard',
    'spawnKillBurst',
  ]) {
    scene[name] = GameScene.prototype[name];
  }
  scene.initHitFx();
  return { scene, made };
}

describe('hit FX on the scene', () => {
  afterEach(() => Save.setQuality('auto'));

  it('a kill still gets its full shard count when the spark pool is full', () => {
    Save.setQuality('high');
    const { scene } = makeScene();
    for (let i = 0; i < sparks.maxSparks * 3; i++) scene.spawnHitSparks(10, 10, 0, 0);
    expect(liveCount(scene.hitSparks)).toBe(sparks.maxSparks);
    expect(scene.getKillShard()).not.toBeNull();
    scene.spawnKillBurst(10, 10, 'tank');
    const shown = scene.killShards.filter((s) => s.active).length;
    expect(shown).toBe(CFG.kill.burstBaseCount);
    expect(liveCount(scene.hitSparks)).toBe(sparks.maxSparks);
  });

  it('keeps the muzzle flash, ring and spark pools within their own caps', () => {
    Save.setQuality('high');
    const { scene } = makeScene();
    for (let i = 0; i < 20; i++) {
      scene.spawnMuzzleFlash();
      scene.spawnDeathRing(0, 0);
    }
    expect(liveCount(scene.hitMuzzle)).toBe(CFG.hitFx.muzzle.max);
    expect(liveCount(scene.hitRings)).toBe(CFG.hitFx.ring.max);
  });

  it('draws one spark in a crowd and two otherwise', () => {
    Save.setQuality('high');
    const crowd = makeScene({ enemies: { countActive: () => sparks.crowdThreshold + 1 } });
    crowd.scene.spawnHitSparks(10, 0, 0, 0);
    expect(liveCount(crowd.scene.hitSparks)).toBe(1);
    const calm = makeScene();
    calm.scene.spawnHitSparks(10, 0, 0, 0);
    expect(liveCount(calm.scene.hitSparks)).toBe(2);
  });

  it('creates no objects and draws no random numbers in Low', () => {
    Save.setQuality('low');
    const { scene, made } = makeScene();
    const random = vi.spyOn(Math, 'random');
    scene.spawnMuzzleFlash();
    scene.spawnHitSparks(10, 0, 0, 0);
    scene.spawnDeathRing(0, 0);
    expect(random).not.toHaveBeenCalled();
    random.mockRestore();
    expect(made).toHaveLength(0);
  });

  it('draws no random numbers in High either', () => {
    Save.setQuality('high');
    const { scene } = makeScene();
    const random = vi.spyOn(Math, 'random');
    scene.spawnMuzzleFlash();
    scene.spawnHitSparks(10, 0, 0, 0);
    scene.spawnDeathRing(0, 0);
    scene.updateHitFx(16);
    expect(random).not.toHaveBeenCalled();
    random.mockRestore();
  });

  it('expires effects as time advances, tracks the peak, and destroys them', () => {
    Save.setQuality('high');
    const { scene, made } = makeScene();
    scene.spawnMuzzleFlash();
    scene.spawnHitSparks(10, 0, 0, 0);
    scene.spawnDeathRing(0, 0);
    scene.updateHitFx(1);
    expect(scene.hitFxPeak).toBe(4);
    scene.updateHitFx(1000);
    expect(liveCount([...scene.hitMuzzle, ...scene.hitSparks, ...scene.hitRings])).toBe(0);
    expect(scene.hitFxPeak).toBe(4);
    scene.destroyHitFx();
    for (const s of made) expect(s.destroy).toHaveBeenCalled();
    expect(scene.hitSparks).toEqual([]);
  });
});
