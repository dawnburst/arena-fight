import { describe, expect, it } from 'vitest';
import { CFG } from '../src/config.js';
import { applyHeal, canSpawnHeal, heartPoints, rollHealDelay } from '../src/healPickup.js';

// AF-0239: rare healing heart. The rules are pure; the scene spawns and draws.

const cfg = CFG.heal;
const base = { hp: 2, maxHp: 3, active: false, demo: false, tutorial: false, gameOver: false };

describe('heal config (the owner tunes it here)', () => {
  it('matches the proposal', () => {
    expect(cfg.spawnDelayMinMs).toBe(90000);
    expect(cfg.spawnDelayMaxMs).toBe(150000);
    expect(cfg.lifetimeMs).toBe(6000);
    expect(cfg.amount).toBe(1);
    expect(cfg.warnLastMs).toBeLessThan(cfg.lifetimeMs);
  });
});

describe('spawn timing', () => {
  it('draws exactly one interval per spawn, from the injected (seeded) stream', () => {
    const calls = [];
    const between = (a, b) => {
      calls.push([a, b]);
      return a;
    };
    expect(rollHealDelay(cfg, between)).toBe(90000);
    expect(calls).toEqual([[90000, 150000]]);
  });
  it('stays inside 90-150 s at both ends of the stream', () => {
    expect(rollHealDelay(cfg, (a) => a)).toBe(90000);
    expect(rollHealDelay(cfg, (_a, b) => b)).toBe(150000);
  });
});

describe('spawn rule', () => {
  it('only while below max HP', () => {
    expect(canSpawnHeal(base)).toBe(true);
    expect(canSpawnHeal({ ...base, hp: 3 })).toBe(false);
    expect(canSpawnHeal({ ...base, hp: 1, maxHp: 1 })).toBe(false);
  });
  it('not while one is out, in the tutorial, the demo or after death', () => {
    expect(canSpawnHeal({ ...base, active: true })).toBe(false);
    expect(canSpawnHeal({ ...base, tutorial: true })).toBe(false);
    expect(canSpawnHeal({ ...base, demo: true })).toBe(false);
    expect(canSpawnHeal({ ...base, gameOver: true })).toBe(false);
    expect(canSpawnHeal({ ...base, hp: 0 })).toBe(false);
  });
  it('follows a raised max HP (Steel Plate gift: 3 of 4)', () => {
    expect(canSpawnHeal({ ...base, hp: 3, maxHp: 4 })).toBe(true);
  });
});

describe('heal amount and the HP cap', () => {
  it('restores one HP', () => {
    expect(applyHeal(1, 3, cfg.amount)).toEqual({ hp: 2, healed: 1 });
  });
  it('never goes above max', () => {
    expect(applyHeal(3, 3, 1)).toEqual({ hp: 3, healed: 0 });
    expect(applyHeal(2, 3, 5)).toEqual({ hp: 3, healed: 1 });
  });
  it('respects a max of 1, a Glass Cannon max of 2 and a temporary gift max of 4', () => {
    expect(applyHeal(1, 1, 1)).toEqual({ hp: 1, healed: 0 });
    expect(applyHeal(3, 4, 1)).toEqual({ hp: 4, healed: 1 });
    expect(applyHeal(4, 4, 1)).toEqual({ hp: 4, healed: 0 });
  });
  it('a gift that clamped max HP down (hp 2 of temp max 2) heals nothing', () => {
    expect(applyHeal(2, 2, 1)).toEqual({ hp: 2, healed: 0 });
  });
});

describe('heart outline', () => {
  it('fits its box', () => {
    const pts = heartPoints(28, 3);
    expect(pts.length).toBeGreaterThan(20);
    for (const p of pts) {
      expect(p.x).toBeGreaterThanOrEqual(3 - 1e-6);
      expect(p.x).toBeLessThanOrEqual(25 + 1e-6);
      expect(p.y).toBeGreaterThanOrEqual(3 - 1e-6);
      expect(p.y).toBeLessThanOrEqual(25 + 1e-6);
    }
  });
});
