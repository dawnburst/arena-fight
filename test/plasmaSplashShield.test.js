import { describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
import GameScene from '../src/scenes/GameScene.js';

vi.mock('phaser', () => {
  class Scene {}
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const stub = {
    Scene,
    Math: {
      Between: (a) => a,
      Clamp: (v, lo, hi) => Math.min(hi, Math.max(lo, v)),
      Angle: { Wrap: wrap },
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

function shielded(x, y, facingAngle) {
  return {
    x,
    y,
    type: 'shielded',
    active: true,
    hp: 100,
    maxHp: 100,
    facingAngle,
    setTint: () => {},
    destroy() {
      this.active = false;
    },
  };
}

// Plasma bullet hits a shielded enemy that faces a shooter on `side`.
function fire(side) {
  const dx = side === 'west' ? -1 : 1;
  const facing = dx < 0 ? Math.PI : 0;
  const enemy = shielded(400, 300, facing);
  const other = shielded(400, 330, facing);
  const log = [];
  const scene = {
    time: { now: 0, delayedCall: () => ({ remove() {} }) },
    tweens: { add: () => {} },
    add: { circle: () => ({ destroy() {} }) },
    enemies: { getChildren: () => [enemy, other] },
    runStats: { shotsHit: 0 },
    demo: true,
    hitAimedWeak: false,
    flashEnemyHit: () => {},
    spawnHitSparks: () => {},
    spawnDeathRing: () => {},
    spawnExplosion: () => {},
    applyDamageTint: () => {},
    maybeStartNextWave: () => {},
    damageEnemy(e, sx, sy, amt) {
      const before = e.hp;
      const r = P.damageEnemy.call(this, e, sx, sy, amt);
      log.push({ e, taken: before - e.hp });
      return r;
    },
  };
  const bullet = { x: 400 + dx * 14, y: 300, bulletMods: { aoeRadius: 60 }, destroy() {} };
  P.onBulletHitEnemy.call(scene, bullet, enemy);
  return { log, enemy };
}

describe('plasma splash vs shielded enemies', () => {
  for (const side of ['west', 'east']) {
    it(`splash tick is blocked on a shielded enemy facing a shooter to the ${side}`, () => {
      const { log, enemy } = fire(side);
      const m = CFG.shielded.frontDamageMult;
      expect(log.filter((l) => l.e === enemy).map((l) => l.taken)).toEqual([m, m]);
      expect(log.filter((l) => l.e !== enemy).map((l) => l.taken)).toEqual([m]);
    });
  }
});
