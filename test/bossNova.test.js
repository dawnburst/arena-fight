import { describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
import GameScene from '../src/scenes/GameScene.js';

vi.mock('phaser', () => {
  class Scene {}
  const PhaserMath = {
    Distance: { Between: (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1) },
  };
  const stub = { Scene, Math: PhaserMath, Display: {}, Utils: {} };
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

function makeShape() {
  const s = { destroyed: false };
  s.setStrokeStyle = () => s;
  s.setDepth = () => s;
  s.destroy = () => {
    s.destroyed = true;
  };
  return s;
}

function setup() {
  const boss = { active: true, x: 100, y: 100 };
  const shapes = [];
  const tweens = [];
  let timer = null;
  const scene = {
    boss,
    bossActive: true,
    gameOver: false,
    player: { sprite: { x: 110, y: 100 } },
    add: {
      circle: (x, y, r, _color, alpha) => {
        const s = makeShape();
        Object.assign(s, { x, y, r, alpha });
        shapes.push(s);
        return s;
      },
    },
    tweens: { add: (t) => tweens.push(t) },
    time: {
      delayedCall: (_ms, cb) => {
        timer = cb;
      },
    },
    cameras: { main: { shake: vi.fn() } },
    damagePlayer: vi.fn(),
  };
  GameScene.prototype.bossNova.call(scene, boss);
  return { scene, boss, shapes, tweens, fire: () => timer() };
}

describe('bossNova windup callback', () => {
  it('damages the player in radius while the boss is alive (control)', () => {
    const { scene, shapes, fire } = setup();
    fire();
    expect(scene.damagePlayer).toHaveBeenCalledTimes(1);
    expect(scene.damagePlayer).toHaveBeenCalledWith(CFG.boss.powers.nova.damage, 'boss:nova');
    expect(scene.cameras.main.shake).toHaveBeenCalled();
    expect(shapes[0].destroyed).toBe(true);
    expect(shapes[1].destroyed).toBe(true);
  });

  it('draws a static outline at the full radius and grows only the inner fill', () => {
    const { shapes, tweens } = setup();
    const radius = CFG.boss.powers.nova.radius;
    const [outline, fill] = shapes;
    expect(outline.r).toBe(radius);
    expect(outline.alpha).toBe(0);
    expect(fill.r).toBe(radius);
    expect(fill.alpha).toBeLessThanOrEqual(0.06);
    const growing = tweens.filter((t) => t.scale);
    expect(growing).toHaveLength(1);
    expect(growing[0].targets).toBe(fill);
    expect(growing[0].duration).toBe(CFG.boss.powers.nova.windupMs);
  });

  const gone = {
    'bossActive is false': (s) => {
      s.bossActive = false;
    },
    'boss.active is false': (_s, b) => {
      b.active = false;
    },
    'this.boss is a different boss': (s) => {
      s.boss = { active: true };
    },
    'this.boss is cleared': (s) => {
      s.boss = null;
    },
  };
  for (const [name, mutate] of Object.entries(gone)) {
    it(`only cleans up the telegraph when ${name}`, () => {
      const { scene, boss, shapes, fire } = setup();
      mutate(scene, boss);
      fire();
      expect(scene.damagePlayer).not.toHaveBeenCalled();
      expect(scene.cameras.main.shake).not.toHaveBeenCalled();
      expect(shapes).toHaveLength(2);
      expect(shapes.every((x) => x.destroyed)).toBe(true);
    });
  }
});
