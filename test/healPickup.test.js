import { describe, expect, it } from 'vitest';
import { CFG } from '../src/config.js';
import {
  applyHeal,
  canSpawnHeal,
  endHealWave,
  healMissed,
  healStep,
  healTaken,
  heartPoints,
  rollWaveHeart,
} from '../src/healPickup.js';

// AF-0239: rare healing heart. The rules are pure; the scene spawns and draws.

const cfg = CFG.heal;
const base = { hp: 2, maxHp: 3, active: false, demo: false, tutorial: false, gameOver: false };

const lo = (a) => a;
const hi = (_a, b) => b;
const ctx = { ...base, enemiesLeft: 10 };
const T = (ms) => ms; // game time in ms

// Seeded-like stream for the scenarios: a fixed list of values, in order.
const stream = (...values) => {
  const calls = [];
  const fn = (a, b) => {
    calls.push([a, b]);
    const v = values.length ? values.shift() : a;
    return Math.min(b, Math.max(a, v));
  };
  fn.calls = calls;
  return fn;
};

describe('heal config (the owner tunes it here)', () => {
  it('matches the owner rules and the harness defaults', () => {
    expect(cfg.spawnDelayMinMs).toBe(20000);
    expect(cfg.spawnDelayMaxMs).toBe(25000);
    expect(cfg.maxEnemiesNoHeart).toBe(3);
    expect(cfg.wavePercent).toBe(50);
    expect(cfg.lifetimeMs).toBe(6000);
    expect(cfg.amount).toBe(1);
    expect(cfg.warnLastMs).toBeLessThan(cfg.lifetimeMs);
  });
});

describe('the wave roll (seeded, fixed order)', () => {
  it('draws has-heart first, then the delay, only when the wave has one', () => {
    const between = stream(50, 22000);
    const plan = rollWaveHeart(cfg, between, T(1000));
    expect(between.calls).toEqual([
      [1, 100],
      [20000, 25000],
    ]);
    expect(plan).toEqual({ enabled: true, taken: false, ended: false, dueAt: 23000 });
  });
  it('a wave that rolled "no" has no heart and draws no delay', () => {
    const between = stream(51);
    const plan = rollWaveHeart(cfg, between, T(0));
    expect(between.calls).toEqual([[1, 100]]);
    expect(plan.enabled).toBe(false);
    expect(plan.dueAt).toBeNull();
    const none = { ...ctx };
    for (let t = 0; t < 120000; t += 100) expect(healStep(plan, t, none, cfg, lo)).toBe(false);
  });
  it('about wavePercent of waves have a heart', () => {
    let yes = 0;
    for (let i = 1; i <= 100; i++) if (rollWaveHeart(cfg, stream(i), 0).enabled) yes += 1;
    expect(yes).toBe(cfg.wavePercent);
  });
  it('the first heart lands inside 20-25 s of the wave start', () => {
    for (const roll of [lo, hi, (a, b) => Math.floor((a + b) / 2)]) {
      const plan = rollWaveHeart(cfg, stream(1, roll(20000, 25000)), T(5000));
      expect(plan.dueAt - 5000).toBeGreaterThanOrEqual(20000);
      expect(plan.dueAt - 5000).toBeLessThanOrEqual(25000);
      expect(healStep(plan, plan.dueAt - 1, ctx, cfg, lo)).toBe(false);
      expect(healStep(plan, plan.dueAt, ctx, cfg, lo)).toBe(true);
    }
  });
});

describe('one heart taken per wave, a missed one comes again', () => {
  it('no second heart after one was taken, however long the wave lasts', () => {
    const plan = rollWaveHeart(cfg, stream(1, 20000), 0);
    expect(healStep(plan, 20000, ctx, cfg, lo)).toBe(true);
    healTaken(plan);
    for (let t = 20000; t < 600000; t += 500) expect(healStep(plan, t, ctx, cfg, lo)).toBe(false);
  });
  it('a missed heart re-appears 20-25 s after it vanished (6 s after it spawned)', () => {
    const plan = rollWaveHeart(cfg, stream(1, 20000), 0);
    expect(healStep(plan, 20000, ctx, cfg, lo)).toBe(true);
    expect(plan.dueAt).toBeNull(); // nothing pending while the heart is out
    const vanish = 20000 + cfg.lifetimeMs;
    healMissed(plan, vanish, cfg, hi);
    expect(plan.dueAt).toBe(vanish + 25000);
    healMissed(plan, vanish, cfg, lo);
    expect(plan.dueAt).toBe(vanish + 20000);
    expect(healStep(plan, vanish + 19999, ctx, cfg, lo)).toBe(false);
    expect(healStep(plan, vanish + 20000, ctx, cfg, lo)).toBe(true);
  });
  it('a missed heart can come again and again until one is taken', () => {
    const plan = rollWaveHeart(cfg, stream(1, 20000), 0);
    let now = 0;
    let shown = 0;
    for (let i = 0; i < 3; i++) {
      now = plan.dueAt;
      expect(healStep(plan, now, ctx, cfg, lo)).toBe(true);
      shown += 1;
      now += cfg.lifetimeMs;
      healMissed(plan, now, cfg, lo);
    }
    expect(shown).toBe(3);
    now = plan.dueAt;
    expect(healStep(plan, now, ctx, cfg, lo)).toBe(true);
    healTaken(plan);
    expect(healStep(plan, now + 100000, ctx, cfg, lo)).toBe(false);
  });
  it('a heart of an ended wave does not come back, and a taken one ends nothing new', () => {
    const plan = rollWaveHeart(cfg, stream(1, 20000), 0);
    healStep(plan, 20000, ctx, cfg, lo);
    endHealWave(plan);
    healMissed(plan, 26000, cfg, lo);
    expect(plan.dueAt).toBeNull();
    expect(healStep(plan, 100000, ctx, cfg, lo)).toBe(false);
  });
});

describe('nothing is saved up', () => {
  it('at full HP the delay is re-rolled 20-25 s from now, no heart appears later at once', () => {
    const plan = rollWaveHeart(cfg, stream(1, 20000), 0);
    const full = { ...ctx, hp: 3 };
    expect(healStep(plan, 20000, full, cfg, hi)).toBe(false);
    expect(plan.dueAt).toBe(45000);
    // hurt right after: still waits for the new delay
    expect(healStep(plan, 20001, ctx, cfg, lo)).toBe(false);
    expect(healStep(plan, 44999, ctx, cfg, lo)).toBe(false);
    expect(healStep(plan, 45000, ctx, cfg, lo)).toBe(true);
  });
  it('with 3 or fewer enemies left at the end of the delay, a new delay is rolled', () => {
    const plan = rollWaveHeart(cfg, stream(1, 20000), 0);
    expect(healStep(plan, 20000, { ...ctx, enemiesLeft: 3 }, cfg, lo)).toBe(false);
    expect(plan.dueAt).toBe(40000);
    expect(healStep(plan, 40000, { ...ctx, enemiesLeft: 4 }, cfg, lo)).toBe(true);
  });
});

describe('spawn rule', () => {
  it('only while below max HP', () => {
    expect(canSpawnHeal(ctx, cfg)).toBe(true);
    expect(canSpawnHeal({ ...ctx, hp: 3 }, cfg)).toBe(false);
    expect(canSpawnHeal({ ...ctx, hp: 1, maxHp: 1 }, cfg)).toBe(false);
  });
  it('not while one is out, in the tutorial, the demo or after death', () => {
    expect(canSpawnHeal({ ...ctx, active: true }, cfg)).toBe(false);
    expect(canSpawnHeal({ ...ctx, tutorial: true }, cfg)).toBe(false);
    expect(canSpawnHeal({ ...ctx, demo: true }, cfg)).toBe(false);
    expect(canSpawnHeal({ ...ctx, gameOver: true }, cfg)).toBe(false);
    expect(canSpawnHeal({ ...ctx, hp: 0 }, cfg)).toBe(false);
  });
  it('follows a raised max HP (Steel Plate gift: 3 of 4)', () => {
    expect(canSpawnHeal({ ...ctx, hp: 3, maxHp: 4 }, cfg)).toBe(true);
  });
  it('never with 3 or fewer enemies left (alive plus still to spawn)', () => {
    for (const n of [0, 1, 2, 3]) expect(canSpawnHeal({ ...ctx, enemiesLeft: n }, cfg)).toBe(false);
    expect(canSpawnHeal({ ...ctx, enemiesLeft: 4 }, cfg)).toBe(true);
  });
  it('counts a boss as an enemy: a boss with 2 minions gives none, with 3 it does', () => {
    const boss = 1;
    expect(canSpawnHeal({ ...ctx, enemiesLeft: boss + 2 }, cfg)).toBe(false);
    expect(canSpawnHeal({ ...ctx, enemiesLeft: boss + 3 }, cfg)).toBe(true);
    expect(canSpawnHeal({ ...ctx, enemiesLeft: boss }, cfg)).toBe(false);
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
