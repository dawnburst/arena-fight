import { afterEach, describe, expect, it, vi } from 'vitest';
import { getWeapon } from '../src/catalog.js';
import { CFG } from '../src/config.js';
import {
  blastExtent,
  bossBlasts,
  hashSeed,
  layerCounts,
  makeJitter,
  particleFrame,
  planExplosion,
  ringFrameAt,
} from '../src/explosion.js';

// AF-0364: pixel explosions. The plan is pure, so every rule is checked here.

const C = CFG.explosion;
const plasmaRadius = getWeapon('plasma').fire.bulletMods.aoeRadius;
const RADII = {
  bomber: CFG.bomber.explosionRadius,
  plasma: plasmaRadius,
  boss: CFG.boss.radius * C.bossScale,
};

afterEach(() => vi.restoreAllMocks());

describe('size matches the damage radius', () => {
  for (const [name, radius] of Object.entries(RADII)) {
    it(`${name}: nothing is drawn outside ${radius}px, the outer ring ends on it`, () => {
      for (let serial = 0; serial < 40; serial++) {
        const plan = planExplosion({ x: 100 + serial, y: 200, radius, serial });
        // the outer ring is the blast edge; a square may touch it, never pass it
        expect(blastExtent(plan)).toBeLessThanOrEqual(radius + C.rings[0].width / 2 + 1e-9);
        expect(plan.rings[0].endRadius).toBe(radius);
        for (const p of plan.particles) expect(p.reach + p.size / 2).toBeLessThanOrEqual(radius);
      }
    });
    it(`${name}: the fire fills most of the area`, () => {
      const plan = planExplosion({ x: 5, y: 5, radius, serial: 1 });
      const reach = Math.max(...plan.particles.map((p) => p.reach));
      expect(reach).toBeGreaterThan(radius * 0.7);
    });
  }

  it('uses the real bomber and Plasma numbers', () => {
    expect(RADII.bomber).toBe(78);
    expect(RADII.plasma).toBe(60);
  });

  it('the boss death satellites are smaller blasts around the centre', () => {
    const blasts = bossBlasts(400, 300, CFG.boss.radius);
    expect(blasts[0]).toMatchObject({ x: 400, y: 300, radius: RADII.boss, delayMs: 0 });
    expect(blasts).toHaveLength(1 + C.bossSatellites.length);
    for (const b of blasts.slice(1)) expect(b.radius).toBeLessThan(RADII.boss);
  });
});

describe('caps and quality', () => {
  it('one blast never starts more than maxPerBlast squares', () => {
    for (const radius of [20, 78, 300, 2000]) {
      expect(planExplosion({ x: 0, y: 0, radius }).particles.length).toBeLessThanOrEqual(
        C.maxPerBlast,
      );
    }
  });

  it('the pool caps are sane', () => {
    expect(C.maxParticles).toBeLessThanOrEqual(160);
    expect(C.maxRings).toBeLessThanOrEqual(8);
    expect(C.maxParticles).toBeGreaterThanOrEqual(C.maxPerBlast);
  });

  it('has the four square layers and two rings on High', () => {
    const plan = planExplosion({ x: 1, y: 2, radius: 78, serial: 3 });
    const layers = new Set(plan.particles.map((p) => p.layer));
    expect([...layers].sort()).toEqual(['core', 'ember', 'fire', 'smoke']);
    expect(plan.rings).toHaveLength(2);
  });

  it('Low drops smoke and embers, keeps one ring and far fewer squares', () => {
    const high = planExplosion({ x: 1, y: 2, radius: 78, serial: 3 });
    const low = planExplosion({ x: 1, y: 2, radius: 78, serial: 3, low: true });
    expect(low.particles.some((p) => p.layer === 'smoke' || p.layer === 'ember')).toBe(false);
    expect(low.rings).toHaveLength(1);
    expect(low.particles.length).toBeLessThan(high.particles.length / 2);
    expect(low.particles.length).toBeGreaterThan(0);
  });

  it('reduce effects halves the squares, drops embers and the second ring, dims the core', () => {
    const high = layerCounts(78, {});
    const red = layerCounts(78, { reduced: true });
    expect(red.fire).toBeLessThan(high.fire);
    expect(red.embers).toBe(0);
    const plan = planExplosion({ x: 1, y: 2, radius: 78, serial: 3, reduced: true });
    expect(plan.rings).toHaveLength(1);
    expect(plan.particles.find((p) => p.layer === 'core').alpha).toBe(C.reduced.coreAlpha);
  });
});

describe('deterministic jitter', () => {
  it('same input gives the same plan', () => {
    const a = planExplosion({ x: 321, y: 123, radius: 60, serial: 7 });
    const b = planExplosion({ x: 321, y: 123, radius: 60, serial: 7 });
    expect(b).toEqual(a);
  });

  it('a different counter or position gives a different plan', () => {
    const a = planExplosion({ x: 321, y: 123, radius: 60, serial: 7 });
    expect(planExplosion({ x: 321, y: 123, radius: 60, serial: 8 })).not.toEqual(a);
    expect(planExplosion({ x: 322, y: 123, radius: 60, serial: 7 })).not.toEqual(a);
  });

  it('never calls Math.random', () => {
    const spy = vi.spyOn(Math, 'random');
    planExplosion({ x: 9, y: 9, radius: 78, serial: 1 });
    planExplosion({ x: 9, y: 9, radius: 78, serial: 2, low: true });
    planExplosion({ x: 9, y: 9, radius: 78, serial: 3, reduced: true });
    bossBlasts(1, 2, 46);
    makeJitter(hashSeed(1, 2, 3))();
    expect(spy).not.toHaveBeenCalled();
  });

  it('the generator stays in [0, 1)', () => {
    const rnd = makeJitter(hashSeed(4, 5, 6));
    for (let i = 0; i < 1000; i++) {
      const v = rnd();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('frames', () => {
  const plan = planExplosion({ x: 0, y: 0, radius: 78, serial: 1 });
  const fire = plan.particles.find((p) => p.layer === 'fire');

  it('a square waits for its delay, ends at its reach, then is gone', () => {
    expect(particleFrame(fire, -1)).toBeNull();
    const start = particleFrame(fire, 0);
    expect(Math.hypot(start.dx, start.dy)).toBe(0);
    const late = particleFrame(fire, fire.lifeMs - 1);
    expect(Math.hypot(late.dx, late.dy)).toBeLessThanOrEqual(fire.reach);
    expect(particleFrame(fire, fire.lifeMs)).toBeNull();
  });

  it('colours cool from the first stage to the last; alpha fades at the end', () => {
    expect(particleFrame(fire, 0).color).toBe(0);
    expect(particleFrame(fire, fire.lifeMs - 1).color).toBe(fire.colors.length - 1);
    expect(particleFrame(fire, fire.lifeMs - 1).alpha).toBeLessThan(0.1);
  });

  it('rings grow to the end radius and fade', () => {
    const r = plan.rings[0];
    expect(ringFrameAt(r, -5)).toBeNull();
    expect(ringFrameAt(r, 0).radius).toBe(r.startRadius);
    expect(ringFrameAt(r, r.lifeMs - 1).radius).toBeCloseTo(r.endRadius, 0);
    expect(ringFrameAt(r, r.lifeMs)).toBeNull();
  });

  it('draws below enemy shots (4.5), aim lines (3.8) and enemies (4)', () => {
    expect(C.depth + 0.01).toBeLessThan(3.8);
  });
});
