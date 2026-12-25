import { describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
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

// AF-0156: a coin's life counts down by live-frame deltas, so frames that do
// not run updateCoins (pause, cheat prompt, tutorial freeze) cost no life.

function makeCoin(lifeMs) {
  return {
    x: 700,
    y: 500,
    lifeMs,
    alpha: 1,
    destroyed: false,
    body: { velocity: { x: 0, y: 0 }, setVelocity() {} },
    setAlpha(a) {
      this.alpha = a;
    },
    destroy() {
      this.destroyed = true;
    },
  };
}

function makeScene(coins) {
  return {
    player: { sprite: { x: 50, y: 50 } },
    runtime: { magnetRadius: 10 },
    coins: { getChildren: () => coins.filter((c) => !c.destroyed) },
  };
}

// Run `ms` of live frames at `step` ms each; returns ms elapsed at despawn, or null.
function run(scene, coin, ms, step = 16) {
  for (let t = step; t <= ms; t += step) {
    GameScene.prototype.updateCoins.call(scene, t, step);
    if (coin.destroyed) return t;
  }
  return null;
}

describe('coin lifetime countdown', () => {
  it('despawns after CFG.coin.lifetimeMs of live frames (±100 ms)', () => {
    const coin = makeCoin(CFG.coin.lifetimeMs);
    const gone = run(makeScene([coin]), coin, CFG.coin.lifetimeMs + 500);
    expect(gone).not.toBeNull();
    expect(Math.abs(gone - CFG.coin.lifetimeMs)).toBeLessThanOrEqual(100);
  });

  it('frames skipped by a freeze do not consume life; the rest runs after resume (±150 ms)', () => {
    const coin = makeCoin(CFG.coin.lifetimeMs);
    const scene = makeScene([coin]);
    run(scene, coin, 4000);
    expect(coin.destroyed).toBe(false);
    // A 30 s pause: updateCoins is not called. Then resume.
    const gone = run(scene, coin, 2000);
    expect(gone).not.toBeNull();
    expect(Math.abs(gone - (CFG.coin.lifetimeMs - 4000))).toBeLessThanOrEqual(150);
  });

  it('clamps one long frame to 100 ms of life', () => {
    const coin = makeCoin(CFG.coin.lifetimeMs);
    GameScene.prototype.updateCoins.call(makeScene([coin]), 10_000, 5000);
    expect(coin.destroyed).toBe(false);
    expect(coin.lifeMs).toBe(CFG.coin.lifetimeMs - 100);
  });

  it('blinks only during the last warnLastMs', () => {
    const coin = makeCoin(CFG.coin.lifetimeMs);
    const scene = makeScene([coin]);
    run(scene, coin, CFG.coin.lifetimeMs - CFG.coin.warnLastMs - 100);
    expect(coin.alpha).toBe(1);
    run(scene, coin, 200);
    expect(coin.alpha).toBeLessThan(1);
  });

  it.each([null, undefined])('a coin with lifeMs %s (boss, tutorial) never expires', (lifeMs) => {
    const coin = makeCoin(lifeMs);
    expect(run(makeScene([coin]), coin, 60_000, 100)).toBeNull();
    expect(coin.alpha).toBe(1);
  });
});
