import { describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
import GameScene from '../src/scenes/GameScene.js';

vi.mock('phaser', () => {
  class Scene {}
  const stub = {
    Scene,
    Math: {
      Clamp: (v, lo, hi) => Math.min(hi, Math.max(lo, v)),
      Distance: { Between: (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1) },
    },
    Display: {
      Color: {
        Interpolate: {
          RGBWithRGB: (r1, g1, b1, r2, g2, b2, length, index) => ({
            r: r1 + ((r2 - r1) * index) / length,
            g: g1 + ((g2 - g1) * index) / length,
            b: b1 + ((b2 - b1) * index) / length,
          }),
        },
        GetColor: (r, g, b) => (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b),
      },
    },
    Utils: {},
  };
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

const P = GameScene.prototype;
const GREEN = 0x69f0ae;

function makeEnemy(type, hp, maxHp, extra = {}) {
  return {
    type,
    hp,
    maxHp,
    active: true,
    x: 100,
    y: 100,
    tint: 0xffffff,
    tinted: false,
    setTint(c) {
      this.tint = c;
      this.tinted = true;
    },
    clearTint() {
      this.tint = 0xffffff;
      this.tinted = false;
    },
    ...extra,
  };
}

function setup(targets) {
  const callbacks = [];
  const healer = makeEnemy('healer', 2, 2, { nextHealAt: 0, speed: 0 });
  const scene = {
    time: {
      now: 1000,
      delayedCall: vi.fn((ms, fn) => callbacks.push({ ms, fn })),
    },
    tweens: { add: vi.fn() },
    add: { circle: () => ({ setDepth: () => ({}) }) },
    enemies: { getChildren: () => [healer, ...targets] },
    keepRange: () => {},
  };
  scene.applyDamageTint = P.applyDamageTint.bind(scene);
  const heal = () => P.updateHealer.call(scene, healer, 0, 0, 1000);
  return { scene, heal, callbacks };
}

describe('healer heal tint (AF-0142)', () => {
  it('keeps the damage tint when the target is still hurt after the flash', () => {
    const tank = makeEnemy('tank', 3, 8);
    const { scene, heal, callbacks } = setup([tank]);
    scene.applyDamageTint(tank);
    heal();
    expect(tank.hp).toBe(3 + CFG.healer.healAmount);
    expect(tank.tint).toBe(GREEN);
    expect(callbacks).toHaveLength(1);
    expect(callbacks[0].ms).toBe(140);
    callbacks[0].fn();
    const ref = makeEnemy('tank', tank.hp, 8);
    scene.applyDamageTint(ref);
    expect(tank.tinted).toBe(true);
    expect(tank.tint).toBe(ref.tint);
    expect(tank.tint).not.toBe(0xffffff);
  });

  it('clears the tint when healed to full', () => {
    const e = makeEnemy('swarmer', 1, 2);
    const { heal, callbacks } = setup([e]);
    heal();
    expect(e.hp).toBe(2);
    expect(e.tint).toBe(GREEN);
    callbacks[0].fn();
    expect(e.tinted).toBe(false);
    expect(e.tint).toBe(0xffffff);
  });

  it('matches post-hit HP when hit during the flash', () => {
    const tank = makeEnemy('tank', 3, 8);
    const { scene, heal, callbacks } = setup([tank]);
    heal();
    tank.hp -= 2;
    scene.applyDamageTint(tank);
    callbacks[0].fn();
    const ref = makeEnemy('tank', tank.hp, 8);
    scene.applyDamageTint(ref);
    expect(tank.tint).toBe(ref.tint);
    expect(tank.tint).not.toBe(GREEN);
    expect(tank.tint).not.toBe(0xffffff);
  });

  it('does nothing (no error) when the target is inactive', () => {
    const tank = makeEnemy('tank', 3, 8);
    const { heal, callbacks } = setup([tank]);
    heal();
    tank.active = false;
    tank.tint = 0x123456;
    expect(() => callbacks[0].fn()).not.toThrow();
    expect(tank.tint).toBe(0x123456);
  });

  it('a hurt dasher ends on the damage tint, not green; at full it gets baseTint', () => {
    const dasher = makeEnemy('dasher', 1, 4, { baseTint: 0xabcdef });
    const { scene, heal, callbacks } = setup([dasher]);
    heal();
    callbacks[0].fn();
    const ref = makeEnemy('dasher', dasher.hp, 4);
    scene.applyDamageTint(ref);
    expect(dasher.tint).toBe(ref.tint);
    expect(dasher.tint).not.toBe(GREEN);
    const full = makeEnemy('dasher', 4, 4, { baseTint: 0xabcdef });
    scene.applyDamageTint(full);
    expect(full.tint).toBe(0xabcdef);
  });
});
