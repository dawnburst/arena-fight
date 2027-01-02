import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { playSfx } from '../src/audio.js';
import { getWeapon, WEAPONS } from '../src/catalog.js';
import { CFG } from '../src/config.js';
import GameScene from '../src/scenes/GameScene.js';
import { gapElapsed, weaponSfxParams } from '../src/weaponSfx.js';

// AF-0318: the seven formerly silent weapons reuse laser.wav at their own rate and level.

vi.mock('phaser', () => {
  class Scene {}
  const stub = { Scene, Math: {}, Display: {}, Utils: {} };
  return { default: stub, ...stub };
});
vi.mock('../src/audio.js', () => ({
  enterBossMusic: () => {},
  exitBossMusic: () => {},
  playSfx: vi.fn(),
  preloadMusic: () => {},
  preloadSfx: () => {},
  syncMusic: () => {},
}));
vi.mock('../src/skins.js', () => ({ DEFAULT_SKIN_ID: 'default', getSkin: () => null }));

const OWNER = {
  pistol: [1.5, 0.16],
  burst: [1.65, 0.15],
  shotgun: [0.6, 0.34],
  spread: [1.15, 0.2],
  rapid: [1.85, 0.09],
  boomerang: [0.75, 0.24],
  'twin-pulse': [1.3, 0.18],
};

function makeScene(weaponId) {
  const bullets = [];
  const scene = {
    testInput: { fire: true },
    weaponDef: getWeapon(weaponId),
    runtime: { fireRateMult: 1 },
    player: { nextFireAt: 0, sprite: { x: 0, y: 0 } },
    burstShotsRemaining: 0,
    burstNextAt: 0,
    lastLaserSfxAt: -Infinity,
    lastWeaponSfxAt: -Infinity,
    fireBullet: (t, a) => bullets.push([t, a]),
    fireLaser: vi.fn(),
    spawnMuzzleFlash: () => {},
    recordTestEvent: () => {},
    handleFire: GameScene.prototype.handleFire,
    fireWeaponShot: GameScene.prototype.fireWeaponShot,
    playWeaponSfx: GameScene.prototype.playWeaponSfx,
  };
  return { scene, bullets };
}

function run(scene, ms, stepMs = 1000 / 60, t0 = 1000) {
  for (let t = t0; t < t0 + ms - 1e-9; t += stepMs) scene.handleFire(t, stepMs);
}

beforeEach(() => vi.mocked(playSfx).mockReset());

describe('weapon -> sfx params', () => {
  it.each(Object.entries(OWNER))('%s uses the owner-approved rate and volume', (id, [
    rate,
    vol,
  ]) => {
    const p = weaponSfxParams(id);
    expect(p.key).toBe('laser');
    expect(p.rate).toBe(rate);
    // playSfx multiplies the laser base volume: the product is the page's level.
    expect(p.volumeMult * CFG.weaponSfx.reference).toBeCloseTo(vol, 10);
  });

  it('the reference equals the real laser base volume', () => {
    const src = readFileSync('src/audio.js', 'utf8');
    const m = src.match(/laser: \{[^}]*volume: ([\d.]+)/);
    expect(Number(m[1])).toBe(CFG.weaponSfx.reference);
  });

  it('sniper, beam and plasma have no entry (their sounds are unchanged)', () => {
    for (const id of ['sniper', 'beam', 'plasma']) expect(weaponSfxParams(id)).toBeNull();
  });

  it('rates stay inside the playSfx clamp and volume multipliers inside 0..1', () => {
    for (const e of Object.values(CFG.weaponSfx.weapons)) {
      expect(e.rate).toBeGreaterThanOrEqual(0.5);
      expect(e.rate).toBeLessThanOrEqual(2);
      expect(e.volume / CFG.weaponSfx.reference).toBeLessThanOrEqual(1);
    }
  });

  it('only rapid has a minimum gap, longer than its 130 ms shot interval', () => {
    expect(weaponSfxParams('rapid').minGapMs).toBeGreaterThan(130);
    for (const id of Object.keys(OWNER).filter((i) => i !== 'rapid')) {
      expect(weaponSfxParams(id).minGapMs).toBe(0);
    }
  });

  it('gapElapsed', () => {
    expect(gapElapsed(-Infinity, 0, 180)).toBe(true);
    expect(gapElapsed(0, 179, 180)).toBe(false);
    expect(gapElapsed(0, 180, 180)).toBe(true);
    expect(gapElapsed(0, 0, 0)).toBe(true);
  });
});

describe('one sound per trigger pull', () => {
  it.each(['shotgun', 'spread', 'twin-pulse'])('%s plays once for all its bullets', (id) => {
    const { scene, bullets } = makeScene(id);
    scene.handleFire(1000, 16);
    expect(bullets.length).toBe(getWeapon(id).fire.angles.length);
    expect(bullets.length).toBeGreaterThan(1);
    expect(playSfx).toHaveBeenCalledTimes(1);
    const [, key, mult, rate] = vi.mocked(playSfx).mock.calls[0];
    expect(key).toBe('laser');
    expect(rate).toBe(OWNER[id][0]);
    expect(mult * CFG.weaponSfx.reference).toBeCloseTo(OWNER[id][1], 10);
  });

  it.each(['pistol', 'boomerang'])('%s plays once per shot', (id) => {
    const { scene } = makeScene(id);
    scene.handleFire(1000, 16);
    expect(playSfx).toHaveBeenCalledTimes(1);
    expect(vi.mocked(playSfx).mock.calls[0][3]).toBe(OWNER[id][0]);
  });

  it('a held shotgun plays once per cooldown, not per pellet', () => {
    const { scene } = makeScene('shotgun');
    run(scene, 2000);
    const n = vi.mocked(playSfx).mock.calls.length;
    expect(n).toBeGreaterThanOrEqual(2);
    expect(n).toBeLessThanOrEqual(3);
  });
});

describe('burst', () => {
  it('plays once per salvo shot (3), never per bullet', () => {
    const { scene } = makeScene('burst');
    run(scene, 400); // one salvo, 100 ms apart; the next is 600 ms later
    expect(playSfx).toHaveBeenCalledTimes(3);
    for (const c of vi.mocked(playSfx).mock.calls) expect(c[3]).toBe(OWNER.burst[0]);
  });
});

describe('rapid throttle', () => {
  it('plays fewer sounds than shots and never closer than the gap', () => {
    const { scene, bullets } = makeScene('rapid');
    const times = [];
    vi.mocked(playSfx).mockImplementation(() => times.push(scene.lastWeaponSfxAt));
    run(scene, 3000);
    expect(bullets.length).toBeGreaterThan(20);
    expect(times.length).toBeGreaterThan(10);
    expect(times.length).toBeLessThan(bullets.length);
    const gap = CFG.weaponSfx.weapons.rapid.minGapMs;
    for (let i = 1; i < times.length; i++) {
      expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(gap);
    }
    expect(times.length).toBeLessThanOrEqual(Math.ceil(3000 / gap) + 1);
  });
});

describe('unchanged weapons', () => {
  it('sniper plays nothing from playWeaponSfx (fireLaser owns its sound)', () => {
    const { scene } = makeScene('sniper');
    run(scene, 2000);
    expect(scene.fireLaser).toHaveBeenCalled();
    expect(playSfx).not.toHaveBeenCalled(); // fireLaser is stubbed here
  });

  it.each([
    ['beam', 0.45],
    ['plasma', 0.8],
  ])('%s keeps its volume, no rate and the 120 ms gate', (id, vol) => {
    const { scene } = makeScene(id);
    run(scene, 1500);
    const calls = vi.mocked(playSfx).mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls) expect(c).toEqual([scene, 'laser', vol]);
    expect(scene.lastWeaponSfxAt).toBe(-Infinity);
    expect(scene.lastLaserSfxAt).toBeGreaterThan(0);
    expect(calls.length).toBeLessThanOrEqual(Math.ceil(1500 / 120));
  });

  it('every catalog weapon is in the table except the three unchanged ones', () => {
    const silent = WEAPONS.map((w) => w.id).filter((id) => !weaponSfxParams(id));
    expect(silent.sort()).toEqual(['beam', 'plasma', 'sniper']);
  });

  it('the sound path uses no random source', () => {
    const src = readFileSync('src/weaponSfx.js', 'utf8');
    expect(src).not.toMatch(/random|RND|Between/i);
  });
});
