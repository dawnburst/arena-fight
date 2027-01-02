import { describe, expect, it, vi } from 'vitest';
import GameScene from '../src/scenes/GameScene.js';

vi.mock('phaser', () => {
  class Scene {}
  const stub = {
    Scene,
    Math: {
      Between: (a) => a,
      Clamp: (v, lo, hi) => Math.min(hi, Math.max(lo, v)),
      Angle: { Wrap: (a) => Math.atan2(Math.sin(a), Math.cos(a)) },
      Distance: { Squared: (x1, y1, x2, y2) => (x1 - x2) ** 2 + (y1 - y2) ** 2 },
    },
    Display: {},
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

// Mimics a Phaser Group: getChildren() returns the live array and a destroyed
// child is spliced out of it at once.
function liveGroup() {
  const list = [];
  return {
    list,
    getChildren: () => list,
    make(props) {
      const e = {
        active: true,
        type: 'grunt',
        maxHp: props.hp,
        setTint: () => {},
        destroy() {
          this.active = false;
          const i = list.indexOf(this);
          if (i >= 0) list.splice(i, 1);
        },
        ...props,
      };
      list.push(e);
      return e;
    },
  };
}

describe('enemy group iteration survives destroy-on-kill', () => {
  it('plasma splash reaches the enemy right after one it kills', () => {
    const g = liveGroup();
    const a = g.make({ x: 400, y: 300, hp: 5 });
    const b = g.make({ x: 420, y: 300, hp: 1 });
    const c = g.make({ x: 440, y: 300, hp: 1 });
    const scene = {
      time: { now: 0, delayedCall: () => ({ remove() {} }) },
      tweens: { add: () => {} },
      add: { circle: () => ({ destroy() {} }) },
      enemies: g,
      runStats: { shotsHit: 0 },
      demo: true,
      hitAimedWeak: false,
      flashEnemyHit: () => {},
      spawnHitSparks: () => {},
      spawnDeathRing: () => {},
      spawnExplosion: () => {},
      applyDamageTint: () => {},
      cleanupEnemyExtras: () => {},
      onEnemyKilled: () => {},
      maybeStartNextWave: () => {},
      damageEnemy: P.damageEnemy,
    };
    const bullet = { x: 395, y: 300, bulletMods: { aoeRadius: 60 }, destroy() {} };
    P.onBulletHitEnemy.call(scene, bullet, a);
    expect(a.hp).toBe(3);
    expect(b.active).toBe(false);
    expect(c.active).toBe(false);
  });

  it('updateEnemies skips destroyed enemies and updates every active one', () => {
    const g = liveGroup();
    const calls = [];
    const e1 = g.make({ x: 0, y: 0, hp: 1, type: 'bomber' });
    const e2 = g.make({ x: 10, y: 0, hp: 1, type: 'dasher' });
    const e3 = g.make({ x: 20, y: 0, hp: 1, type: 'healer' });
    const e4 = g.make({ x: 30, y: 0, hp: 1, type: 'sniper' });
    const rec = (name, kill) => (enemy) => {
      expect(enemy.active).toBe(true);
      calls.push(`${name}:${enemy.type}`);
      if (kill) kill.destroy();
    };
    const scene = {
      player: { sprite: { x: 100, y: 100 } },
      time: { now: 0 },
      enemies: g,
      faceEnemy: () => {},
      updateBomber: rec('bomber', e1),
      updateDasher: rec('dasher'),
      updateHealer: rec('healer', e4),
      updateSniper: rec('sniper'),
    };
    P.updateEnemies.call(scene);
    // The bomber destroys itself (shifting the live array), the healer destroys
    // the sniper before its turn: dasher still updates, sniper never does.
    expect(calls).toEqual(['bomber:bomber', 'dasher:dasher', 'healer:healer']);
    expect([e2, e3].every((e) => e.active)).toBe(true);
  });
});
