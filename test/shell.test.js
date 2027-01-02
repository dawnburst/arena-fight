import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WEAPONS } from '../src/catalog.js';
import { CFG } from '../src/config.js';
import {
  ejectsShell,
  planShell,
  shellAlpha,
  shellCap,
  shellState,
  stepShell,
} from '../src/shell.js';
import { colorDistance } from '../src/splat.js';

// AF-0367: bouncing shell casings. The plan and the motion are pure, so each rule is
// checked here; the per-pull counting in the scene is covered by e2e/shell.spec.js.

const S = CFG.shell;
const BOUNDS = { minX: 6, maxX: 794, minY: 6, maxY: 594 };
const plan = (over = {}) =>
  planShell({ weaponId: 'pistol', x: 400, y: 300, aim: 0, serial: 0, ...over });
const scene = readFileSync('src/scenes/GameScene.js', 'utf8');

afterEach(() => vi.restoreAllMocks());

// Runs a casing to the end of its life in 16 ms frames; returns the trace.
function run(p, frameMs = 16) {
  const st = shellState(p);
  const trace = [];
  while (shellAlpha(p, st.age) !== null) {
    stepShell(st, frameMs, BOUNDS);
    trace.push({ ...st });
  }
  return { st, trace };
}

describe('which weapons eject a casing', () => {
  it('every solid-round gun does, and the laser, beam, plasma and boomerang do not', () => {
    for (const id of ['pistol', 'burst', 'shotgun', 'spread', 'rapid', 'twin-pulse']) {
      expect(ejectsShell(id), id).toBe(true);
    }
    for (const id of ['sniper', 'beam', 'plasma', 'boomerang']) {
      expect(ejectsShell(id), id).toBe(false);
    }
  });

  it('the list names only real weapons, and no hitscan weapon is on it', () => {
    const ids = WEAPONS.map((w) => w.id);
    for (const id of S.weapons) expect(ids).toContain(id);
    for (const w of WEAPONS.filter((w) => w.fire.bulletMods?.hitscan)) {
      expect(ejectsShell(w.id), w.id).toBe(false);
    }
  });
});

describe('one casing per trigger pull', () => {
  it('is ejected once in each pull path, next to the muzzle flash, never per bullet', () => {
    expect(scene.match(/this\.ejectShell\(\)/g)).toHaveLength(2);
    const fireBullet = scene.slice(
      scene.indexOf('  fireBullet('),
      scene.indexOf('  despawnExpiredBullets'),
    );
    expect(fireBullet).not.toContain('ejectShell');
    // The plain branch ejects after the loop over the pellet angles; the burst branch
    // goes through fireWeaponShot (one per salvo shot), which ejects after its loop.
    const plain = scene.slice(scene.indexOf('    const weaponMods = weapon.fire.bulletMods;'));
    expect(plain.indexOf('this.ejectShell()')).toBeGreaterThan(plain.indexOf('this.fireBullet('));
    const shot = scene.slice(scene.indexOf('  fireWeaponShot('), scene.indexOf('  switchWeapon('));
    expect(shot.match(/ejectShell/g)).toHaveLength(1);
    expect(shot.indexOf('ejectShell')).toBeGreaterThan(shot.indexOf('this.fireBullet('));
    expect(shot.indexOf('ejectShell')).toBeGreaterThan(
      shot.indexOf('}\n    this.spawnMuzzleFlash'),
    );
  });

  it('the multi-pellet weapons are one pull however many angles they fire', () => {
    const angles = (id) => WEAPONS.find((w) => w.id === id).fire.angles.length;
    expect(angles('shotgun')).toBe(6);
    expect(angles('spread')).toBe(3);
    expect(angles('twin-pulse')).toBe(2);
    expect(WEAPONS.find((w) => w.id === 'burst').fire.burst.count).toBe(3);
  });
});

describe('the throw', () => {
  it('is sideways (to the right of the aim), low and slow', () => {
    for (let serial = 0; serial < 40; serial++) {
      const p = plan({ aim: 0, serial });
      const speed = Math.hypot(p.vx, p.vy / 0.7);
      expect(speed).toBeGreaterThanOrEqual(S.eject.speed[0] - 1e-6);
      expect(speed).toBeLessThanOrEqual(S.eject.speed[1] + 1e-6);
      expect(p.vy).toBeGreaterThan(0); // aim 0 (east) -> thrown to the south side
      expect(p.z).toBe(S.eject.height);
      expect(p.vz).toBeGreaterThanOrEqual(S.eject.lift[0]);
      expect(p.vz).toBeLessThanOrEqual(S.eject.lift[1]);
    }
  });

  it('follows the aim round the player', () => {
    const north = plan({ aim: -Math.PI / 2 });
    expect(north.vx).toBeGreaterThan(0); // aim north -> thrown east
  });

  it('is deterministic for the same position and counter, and varies with the counter', () => {
    expect(plan({ serial: 5 })).toEqual(plan({ serial: 5 }));
    expect(plan({ serial: 5 }).vx).not.toBe(plan({ serial: 6 }).vx);
  });

  it('a shotgun shell is bigger than the default', () => {
    expect(plan({ weaponId: 'shotgun' }).w).toBeGreaterThan(plan({}).w);
  });
});

describe('bounce, settle and fade', () => {
  it('hops a couple of times, then lies still on the floor', () => {
    const { trace } = run(plan({ serial: 3 }));
    const bounces = trace.at(-1).bounces;
    expect(bounces).toBeGreaterThanOrEqual(1);
    expect(bounces).toBeLessThanOrEqual(3);
    const rest = trace.find((t) => t.rest);
    expect(rest).toBeDefined();
    expect(rest.z).toBe(0);
    // Once at rest nothing moves.
    const after = trace.slice(trace.indexOf(rest));
    expect(new Set(after.map((t) => `${t.x},${t.y},${t.z},${t.rot}`)).size).toBe(1);
  });

  it('each hop is lower than the one before and the floor speed halves on landing', () => {
    const st = shellState(plan({ serial: 1 }));
    const peaks = [];
    const ratios = [];
    let peak = 0;
    let lastBounces = 0;
    let before = Math.hypot(st.vx, st.vy);
    for (let i = 0; i < 1000 && !st.rest; i++) {
      stepShell(st, 4, BOUNDS);
      peak = Math.max(peak, st.z);
      if (st.bounces > lastBounces) {
        peaks.push(peak);
        peak = 0;
        lastBounces = st.bounces;
        ratios.push(Math.hypot(st.vx, st.vy) / before);
        before = Math.hypot(st.vx, st.vy);
      }
    }
    expect(peaks.length).toBeGreaterThanOrEqual(1);
    for (let i = 1; i < peaks.length; i++) expect(peaks[i]).toBeLessThan(peaks[i - 1]);
    for (const r of ratios) expect(r).toBeCloseTo(S.groundFriction, 1);
  });

  it('the same path comes out of short and long frames, within a few pixels', () => {
    const p = plan({ serial: 9 });
    const a = shellState(p);
    const b = shellState(p);
    for (let i = 0; i < 100; i++) stepShell(a, 10, BOUNDS);
    for (let i = 0; i < 10; i++) stepShell(b, 100, BOUNDS); // split into 50 ms steps
    expect(Math.abs(a.x - b.x)).toBeLessThan(3);
    expect(Math.abs(a.y - b.y)).toBeLessThan(3);
    expect(a.rest).toBe(b.rest);
  });

  it('never leaves the arena', () => {
    for (let serial = 0; serial < 60; serial++) {
      for (const [x, y] of [
        [3, 3],
        [797, 597],
        [400, 2],
      ]) {
        const st = shellState(plan({ x, y, serial, aim: serial }));
        for (let i = 0; i < 400; i++) {
          stepShell(st, 16, BOUNDS);
          expect(st.x).toBeGreaterThanOrEqual(BOUNDS.minX);
          expect(st.x).toBeLessThanOrEqual(BOUNDS.maxX);
          expect(st.y).toBeGreaterThanOrEqual(BOUNDS.minY);
          expect(st.y).toBeLessThanOrEqual(BOUNDS.maxY);
        }
      }
    }
  });

  it('is fully opaque, then fades linearly to nothing over the last fadeMs', () => {
    const p = plan();
    expect(shellAlpha(p, 0)).toBe(p.alpha);
    expect(shellAlpha(p, p.lifeMs - p.fadeMs)).toBe(p.alpha);
    expect(shellAlpha(p, p.lifeMs - p.fadeMs / 2)).toBeCloseTo(p.alpha / 2, 6);
    expect(shellAlpha(p, p.lifeMs)).toBeNull();
    expect(shellAlpha(p, p.lifeMs + 500)).toBeNull();
    const { trace } = run(p);
    expect(trace.length * 16).toBeGreaterThanOrEqual(p.lifeMs - 16);
  });
});

describe('cap, Low and reduce effects', () => {
  it('the cap shrinks on Low and on reduce effects, and both together take the lower', () => {
    expect(shellCap()).toBe(S.maxShells);
    expect(shellCap({ reduced: true })).toBe(S.reduced.maxShells);
    expect(shellCap({ low: true })).toBe(S.low.maxShells);
    expect(shellCap({ low: true, reduced: true })).toBe(
      Math.min(S.low.maxShells, S.reduced.maxShells),
    );
    expect(S.low.maxShells).toBeLessThan(S.maxShells);
    expect(S.reduced.maxShells).toBeLessThan(S.maxShells);
  });

  it('rapid fire (130 ms) would exceed the cap within one casing life, so the cap binds', () => {
    expect(S.lifeMs / 130).toBeGreaterThan(S.maxShells);
  });

  it('Low lives shorter', () => {
    expect(plan({ low: true }).lifeMs).toBe(S.low.lifeMs);
    expect(plan({ low: true }).lifeMs).toBeLessThan(plan().lifeMs);
  });

  it('reduced effects: no hop and no spin, so it lands once and lies still', () => {
    const p = plan({ reduced: true, serial: 2 });
    expect(p.spin).toBe(0);
    const { trace } = run(p);
    expect(trace.at(-1).bounces).toBe(0);
    expect(trace.some((t) => t.rest)).toBe(true);
    expect(new Set(trace.map((t) => t.rot)).size).toBe(1);
  });
});

describe('never reads as a pickup, a shot or a hazard', () => {
  it('its colour is far from every pickup and shot colour', () => {
    for (const [name, c] of Object.entries(S.pickupColors)) {
      expect(colorDistance(S.color, c), name).toBeGreaterThanOrEqual(S.minPickupDistance);
      expect(colorDistance(S.edgeColor, c), `${name} edge`).toBeGreaterThanOrEqual(
        S.minPickupDistance * 0.7,
      );
    }
    for (const [name, c] of Object.entries(CFG.splat.hazardColors)) {
      expect(colorDistance(S.color, c), name).toBeGreaterThanOrEqual(S.minPickupDistance * 0.7);
    }
  });

  it('is a tiny flat rectangle, not a round coin or bullet', () => {
    const p = plan();
    expect(p.w).toBeGreaterThan(p.h);
    expect(p.w).toBeLessThanOrEqual(10);
    expect(p.h).toBeLessThan(CFG.coin.radius * 2);
  });

  it('is drawn above the splats and below the coins, telegraphs, enemies and shots', () => {
    expect(S.depth).toBeGreaterThan(CFG.splat.depth);
    expect(S.depth).toBeLessThan(0); // coins are depth 0
  });
});

describe('no random stream and no clock', () => {
  it('never calls Math.random, and the source does not mention it or Phaser RND', () => {
    const rnd = vi.spyOn(Math, 'random');
    for (let i = 0; i < 20; i++) run(plan({ serial: i }));
    expect(rnd).not.toHaveBeenCalled();
    const src = readFileSync('src/shell.js', 'utf8');
    expect(src.replace(/\/\/.*$/gm, '')).not.toMatch(/Math\.random|Phaser|RND/);
  });

  it('adds no scene-clock deadline, tween or tint', () => {
    const block = scene.slice(scene.indexOf('  initShells()'), scene.indexOf('  destroySplats()'));
    expect(block).toMatch(/updateShells/);
    expect(block).not.toMatch(/time\.now|delayedCall|time\.addEvent|tweens\.add/);
    expect(block).not.toMatch(/setTint|Math\.random/);
  });
});
