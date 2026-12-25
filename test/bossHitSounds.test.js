import { beforeEach, describe, expect, it, vi } from 'vitest';
import GameScene from '../src/scenes/GameScene.js';

const sfx = vi.hoisted(() => vi.fn());

vi.mock('phaser', () => {
  class Scene {}
  const stub = {
    Scene,
    Math: { Distance: { Between: (x1, y1, x2, y2) => Math.hypot(x1 - x2, y1 - y2) } },
    Display: {},
    Utils: {},
  };
  return { default: stub, ...stub };
});
vi.mock('../src/audio.js', () => ({
  enterBossMusic: () => {},
  exitBossMusic: () => {},
  playSfx: (...a) => sfx(...a),
  preloadMusic: () => {},
  preloadSfx: () => {},
  syncMusic: () => {},
}));
vi.mock('../src/skins.js', () => ({ DEFAULT_SKIN_ID: 'default', getSkin: () => null }));

const P = GameScene.prototype;

function setup() {
  const scene = {
    bossHitFx: () => {},
    updateBossBar: () => {},
    recordBossHit: () => {},
    killBoss: vi.fn(() => sfx(scene, 'bossDeath')),
    bossTryPhaseChange: vi.fn(),
    bossShieldShatter: P.bossShieldShatter,
    cameras: { main: { shake: () => {} } },
    add: { circle: () => ({ setStrokeStyle: () => ({ setDepth: () => ({}) }) }) },
    tweens: { add: () => {} },
  };
  return scene;
}

function mkBoss(over = {}) {
  return {
    x: 400,
    y: 300,
    hp: 1000,
    maxHp: 1000,
    shield: 100,
    maxShield: 100,
    shieldUp: true,
    variant: { core: 0xffffff },
    weakPoints: [{ x: 10, y: 10 }],
    ...over,
  };
}

const names = () => sfx.mock.calls.map((c) => c[1]);
const hit = (scene, boss, x = 400, y = 300, amt = 10) => P.damageBoss.call(scene, boss, x, y, amt);

describe('boss hit sounds', () => {
  beforeEach(() => sfx.mockClear());

  it('shield hit that does not shatter plays enemyHit once', () => {
    hit(setup(), mkBoss());
    expect(names()).toEqual(['enemyHit']);
  });

  it('shatter hit plays enemyDeath once and no enemyHit', () => {
    hit(setup(), mkBoss({ shield: 5 }));
    expect(names()).toEqual(['enemyDeath']);
  });

  it('shield-down non-kill hit plays enemyHit once', () => {
    hit(setup(), mkBoss({ shieldUp: false }));
    expect(names()).toEqual(['enemyHit']);
  });

  it('phase change still plays bossPhase', () => {
    const scene = setup();
    scene.bossTryPhaseChange = () => sfx(scene, 'bossPhase');
    hit(scene, mkBoss({ shieldUp: false }));
    expect(names()).toContain('bossPhase');
    expect(names().filter((n) => n === 'enemyHit')).toHaveLength(1);
  });

  it('weak hit plays bossHit once and no enemyHit', () => {
    hit(setup(), mkBoss(), 10, 10);
    expect(names()).toEqual(['bossHit']);
  });

  it('killing hit adds no enemyHit', () => {
    const scene = setup();
    hit(scene, mkBoss({ shieldUp: false, hp: 5 }));
    expect(scene.killBoss).toHaveBeenCalledTimes(1);
    expect(names()).toEqual(['bossDeath']);
  });
});
