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

describe('createPoisonPuddle', () => {
  it('reads fill and stroke styling from CFG.slime and adds no tween', () => {
    const calls = {};
    const puddle = {
      body: { setCircle: () => {}, setOffset: () => {} },
      setStrokeStyle(...a) {
        calls.stroke = a;
        return this;
      },
      setDepth(d) {
        calls.depth = d;
        return this;
      },
    };
    const tween = vi.fn();
    const scene = {
      add: {
        circle: (...a) => {
          calls.circle = a;
          return puddle;
        },
      },
      physics: { add: { existing: () => {} } },
      hazards: { add: () => {} },
      tweens: { add: tween },
    };
    const s = CFG.slime;
    GameScene.prototype.createPoisonPuddle.call(scene, 10, 20, 100);
    expect(calls.circle).toEqual([10, 20, s.puddleRadius, s.puddleFillColor, s.puddleFillAlpha]);
    expect(calls.stroke).toEqual([s.puddleStrokeWidth, s.puddleStrokeColor, s.puddleStrokeAlpha]);
    expect(s.puddleStrokeWidth).toBeGreaterThanOrEqual(2);
    expect(s.puddleStrokeColor).not.toBe(s.puddleFillColor);
    expect(calls.depth).toBeLessThanOrEqual(2.5);
    expect(puddle.expiresAt).toBe(100 + s.puddleLifetimeMs);
    expect(tween).not.toHaveBeenCalled();
  });
});
