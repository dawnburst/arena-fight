import { afterEach, describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
import { Save } from '../src/save.js';
import GameScene from '../src/scenes/GameScene.js';

// AF-0226: what Low quality drops, on the real GameScene methods.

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

function shard() {
  const s = { active: false };
  for (const name of ['setPosition', 'setFillStyle', 'setDisplaySize', 'setAlpha', 'setVisible']) {
    s[name] = () => s;
  }
  s.setActive = (on) => {
    s.active = on;
    return s;
  };
  return s;
}

// Bursts once at `quality`; returns the live shards and the random draws used.
// `full` is a shard pool with nothing free.
function burst(quality, { combo = 8, full = false } = {}) {
  Save.setQuality(quality);
  const shards = [];
  const scene = {
    comboMultiplier: combo,
    getKillShard: () => {
      if (full) return null;
      const s = shard();
      shards.push(s);
      return s;
    },
  };
  const random = vi.spyOn(Math, 'random');
  GameScene.prototype.spawnKillBurst.call(scene, 0, 0, 'swarmer');
  const draws = random.mock.calls.length;
  random.mockRestore();
  return { live: shards.filter((s) => s.active).length, draws };
}

describe('low quality effects', () => {
  afterEach(() => Save.setQuality('auto'));

  it('caps kill shards and draws the same random numbers as High', () => {
    const high = burst('high');
    const low = burst('low');
    expect(high.live).toBeGreaterThan(CFG.quality.low.shardsPerKill);
    expect(low.live).toBe(CFG.quality.low.shardsPerKill);
    expect(low.draws).toBe(high.draws);
  });

  it('draws the same random numbers when the shard pool is full', () => {
    const high = burst('high', { full: true });
    expect(high.live).toBe(0);
    expect(high.draws).toBe(burst('low', { full: true }).draws);
    expect(high.draws).toBe(burst('high').draws);
  });

  it.each([
    ['low', 0],
    ['high', 1],
  ])('shows the boss background on entry in %s with %i tween', (quality, tweens) => {
    Save.setQuality(quality);
    const image = { alpha: 0 };
    for (const name of ['setTexture', 'setOrigin', 'setPosition', 'setScale', 'setVisible']) {
      image[name] = () => image;
    }
    image.setAlpha = (alpha) => {
      image.alpha = alpha;
      return image;
    };
    const scene = {
      bossBgImage: image,
      showPlayerRim: () => {},
      scale: { width: 800, height: 600 },
      textures: { get: () => ({ getSourceImage: () => ({ width: 800, height: 600 }) }) },
      tweens: { killTweensOf: () => {}, add: vi.fn() },
    };
    GameScene.prototype.enterBossBackground.call(scene);
    expect(scene.tweens.add).toHaveBeenCalledTimes(tweens);
    expect(image.alpha).toBe(quality === 'low' ? 1 : 0); // High leaves it to the tween
  });

  it.each([
    ['bossMuzzleFlash', [{ x: 0, y: 0 }, 0xffffff]],
    ['bossDeathBurst', [0, 0]],
  ])('%s draws no circles in Low and still does in High', (method, args) => {
    const circles = (quality) => {
      Save.setQuality(quality);
      const circle = vi.fn(() => ({ setDepth: () => ({}) }));
      const scene = {
        add: { circle },
        tweens: { add: () => {} },
        cameras: { main: { shake: vi.fn() } },
      };
      GameScene.prototype[method].call(scene, ...args);
      // The shake stays: it is free and draws from the seeded random stream.
      if (method === 'bossDeathBurst') expect(scene.cameras.main.shake).toHaveBeenCalled();
      return circle.mock.calls.length;
    };
    expect(circles('low')).toBe(0);
    expect(circles('high')).toBeGreaterThan(0);
  });

  it('drops the boss background without a fade in Low', () => {
    Save.setQuality('low');
    const image = { destroy: vi.fn() };
    const scene = {
      bossBgImage: image,
      hidePlayerRim: () => {},
      tweens: { killTweensOf: () => {}, add: vi.fn() },
    };
    GameScene.prototype.exitBossBackground.call(scene);
    expect(image.destroy).toHaveBeenCalled();
    expect(scene.bossBgImage).toBeNull();
    expect(scene.tweens.add).not.toHaveBeenCalled();
  });
});
