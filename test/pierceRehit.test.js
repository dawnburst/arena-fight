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

// AF-0139: a piercing projectile re-hits a given non-boss enemy at most once per
// CFG.bullet.pierceRehitMs; the boss keeps its own cooldown.
function setup() {
  const damage = vi.fn(() => 1);
  const scene = {
    time: { now: 1000 },
    demo: true,
    hitAimedWeak: false,
    damageEnemy: damage,
    damageBoss: damage, // the boss path counts on the same mock
    bulletNodeHit: vi.fn(() => null), // AF-0016 swept node test, not under test here
    enemies: { getChildren: () => [] },
  };
  const hit = (bullet, enemy) => GameScene.prototype.onBulletHitEnemy.call(scene, bullet, enemy);
  return { scene, hit };
}
const pierce = () => ({
  bulletMods: { piercing: true, boomerang: true },
  x: 0,
  y: 0,
  destroy: vi.fn(),
});
const foe = (type = 'tank', x = 5) => ({ type, active: true, x, y: 5 });

describe('piercing re-hit gap (AF-0139)', () => {
  it('has a config default of 120 ms', () => {
    expect(CFG.bullet.pierceRehitMs).toBe(120);
  });

  it('ignores a second hit on the same enemy inside the gap', () => {
    const { scene, hit } = setup();
    const b = pierce();
    const e = foe();
    hit(b, e);
    scene.time.now += CFG.bullet.pierceRehitMs - 1;
    hit(b, e);
    expect(scene.damageEnemy).toHaveBeenCalledTimes(1);
    expect(b.destroy).not.toHaveBeenCalled();
  });

  it('lands a hit once the gap has passed', () => {
    const { scene, hit } = setup();
    const b = pierce();
    const e = foe();
    hit(b, e);
    scene.time.now += CFG.bullet.pierceRehitMs;
    hit(b, e);
    expect(scene.damageEnemy).toHaveBeenCalledTimes(2);
  });

  it('tracks each enemy separately', () => {
    const { scene, hit } = setup();
    const b = pierce();
    hit(b, foe('swarmer', 1));
    hit(b, foe('swarmer', 2));
    hit(b, foe('swarmer', 3));
    expect(scene.damageEnemy).toHaveBeenCalledTimes(3);
  });

  it('tracks each projectile separately', () => {
    const { scene, hit } = setup();
    const e = foe();
    hit(pierce(), e);
    hit(pierce(), e);
    expect(scene.damageEnemy).toHaveBeenCalledTimes(2);
  });

  it('leaves the boss on its own cooldown', () => {
    const { scene, hit } = setup();
    const b = pierce();
    const boss = foe('boss');
    hit(b, boss);
    scene.time.now += CFG.boss.pierceHitCooldownMs - 1;
    hit(b, boss);
    expect(scene.damageEnemy).toHaveBeenCalledTimes(1);
    scene.time.now += 1;
    hit(b, boss);
    expect(scene.damageEnemy).toHaveBeenCalledTimes(2);
    expect(b.pierceHitAt).toBeUndefined();
  });

  it('does not touch non-piercing bullets: they die on the first hit', () => {
    const { scene, hit } = setup();
    const b = { bulletMods: {}, x: 0, y: 0, destroy: vi.fn() };
    hit(b, foe());
    expect(b.destroy).toHaveBeenCalledTimes(1);
    expect(b.pierceHitAt).toBeUndefined();
    expect(scene.damageEnemy).toHaveBeenCalledTimes(1);
  });
});
