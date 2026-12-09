import { describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
import GameScene from '../src/scenes/GameScene.js';

// Importing real Phaser needs a canvas (absent under happy-dom).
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

function makeScene(mult, combo) {
  const paid = [];
  const scene = {
    bossActive: false,
    demo: false,
    tutorial: false,
    comboMultiplier: combo,
    coinCarry: 0,
    runtime: { coinDropMult: mult, luckyChance: 0 },
    spawnCoins: (_x, _y, n) => paid.push(n),
    dropCoinsForKill: GameScene.prototype.dropCoinsForKill,
  };
  return { scene, paid };
}

const sum = (a) => a.reduce((s, n) => s + n, 0);

describe('Pocket Wallet fractional carry (AF-0047)', () => {
  it('mult 1.2 at combo 1 pays 1190-1200 coins over 1000 kills', () => {
    const { scene, paid } = makeScene(1.2, 1);
    for (let i = 0; i < 1000; i++) scene.dropCoinsForKill(0, 0);
    expect(sum(paid)).toBeGreaterThanOrEqual(1190);
    expect(sum(paid)).toBeLessThanOrEqual(1200);
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('mult 1 pays exactly base at combo %i', (combo) => {
    const { scene, paid } = makeScene(1, combo);
    const base = CFG.store.coinDropPerKillBase + Math.min(combo, CFG.combo.effectScaleCap) - 1;
    for (let i = 0; i < 50; i++) scene.dropCoinsForKill(0, 0);
    expect(paid.every((n) => n === base)).toBe(true);
  });

  it('combo 8, mult 1.2 averages 9.6 +- 0.1 over 100 kills', () => {
    const { scene, paid } = makeScene(1.2, 8);
    for (let i = 0; i < 100; i++) scene.dropCoinsForKill(0, 0);
    expect(Math.abs(sum(paid) / 100 - 9.6)).toBeLessThanOrEqual(0.1);
  });

  it('create() resets the carry for a new run', () => {
    expect(GameScene.prototype.create.toString()).toMatch(/this\.coinCarry\s*=\s*0/);
  });
});
