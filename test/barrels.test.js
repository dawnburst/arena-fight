import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  blastDamage,
  hitBarrel,
  igniteNear,
  lightBarrel,
  makeBarrel,
  nearSegment,
  planBarrels,
  stepBarrels,
} from '../src/barrels.js';
import { CFG } from '../src/config.js';
import TouchControls, { PICKUP_CLEARANCE } from '../src/input/touchControls.js';
import GameScene from '../src/scenes/GameScene.js';

// AF-0369: explosive barrels. Placement, the chain and the damage rules.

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

const B = CFG.barrel;
const AREA = { w: 800, h: 600 };
const PLAYER = { x: 400, y: 300 };

afterEach(() => vi.restoreAllMocks());

function chain() {
  const obj = {};
  for (const m of ['setDepth', 'setScrollFactor', 'setAlpha', 'setOrigin', 'setPosition']) {
    obj[m] = () => obj;
  }
  for (const m of ['clear', 'fillStyle', 'fillCircle', 'lineStyle', 'strokeCircle', 'destroy']) {
    obj[m] = () => {};
  }
  return obj;
}
function makeTouch(w, h = 600) {
  const scene = {
    scale: { width: w, height: h },
    add: { graphics: () => chain(), text: () => chain() },
    input: { addPointer: () => {}, on: () => {}, off: () => {} },
  };
  return new TouchControls(scene, { hasSwitch: true });
}

describe('placement', () => {
  it('places the configured count, inside the margin, clear of the player and each other', () => {
    for (let wave = 1; wave <= 60; wave++) {
      const spots = planBarrels({ wave, salt: 7, area: AREA, player: PLAYER });
      expect(spots.length, `wave ${wave}`).toBe(B.count);
      for (const s of spots) {
        expect(s.x).toBeGreaterThanOrEqual(B.edgeMargin);
        expect(s.x).toBeLessThanOrEqual(AREA.w - B.edgeMargin);
        expect(s.y).toBeGreaterThanOrEqual(B.edgeMargin);
        expect(s.y).toBeLessThanOrEqual(AREA.h - B.edgeMargin);
        expect(Math.hypot(s.x - PLAYER.x, s.y - PLAYER.y)).toBeGreaterThanOrEqual(B.playerClear);
      }
      for (const [i, a] of spots.entries()) {
        for (const b of spots.slice(i + 1)) {
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(B.barrelGap);
        }
      }
    }
  });

  it('is deterministic per wave and salt, and varies with both', () => {
    const a = planBarrels({ wave: 3, salt: 1, area: AREA, player: PLAYER });
    expect(planBarrels({ wave: 3, salt: 1, area: AREA, player: PLAYER })).toEqual(a);
    expect(planBarrels({ wave: 4, salt: 1, area: AREA, player: PLAYER })).not.toEqual(a);
    expect(planBarrels({ wave: 3, salt: 2, area: AREA, player: PLAYER })).not.toEqual(a);
  });

  it('never draws from Math.random', () => {
    const spy = vi.spyOn(Math, 'random');
    for (let wave = 1; wave <= 20; wave++) planBarrels({ wave, area: AREA, player: PLAYER });
    expect(spy).not.toHaveBeenCalled();
  });

  it('clusters every second barrel near the one before it (so chains happen)', () => {
    const spots = planBarrels({ wave: 5, salt: 3, area: AREA, player: PLAYER });
    for (let i = B.clusterEvery - 1; i < spots.length; i += B.clusterEvery) {
      const d = Math.hypot(spots[i].x - spots[i - 1].x, spots[i].y - spots[i - 1].y);
      expect(d).toBeGreaterThanOrEqual(B.barrelGap);
      expect(d).toBeLessThanOrEqual(B.clusterDist[1] + 1);
      expect(d).toBeLessThanOrEqual(B.blastRadius);
    }
  });

  it('keeps clear of the touch controls on phone layouts', () => {
    for (const w of [800, 1066, 1298]) {
      const touch = makeTouch(w);
      const area = { w, h: 600 };
      const occluded = (x, y, m) => touch.isOccluded(x, y, m + PICKUP_CLEARANCE);
      let total = 0;
      for (let wave = 1; wave <= 40; wave++) {
        const spots = planBarrels({ wave, salt: 9, area, player: { x: w / 2, y: 300 }, occluded });
        total += spots.length;
        for (const s of spots) {
          expect(touch.isOccluded(s.x, s.y, B.bodyRadius + PICKUP_CLEARANCE), `${w} w${wave}`).toBe(
            false,
          );
        }
      }
      expect(total).toBeGreaterThan(40 * 2); // most waves still get barrels
    }
  });

  it('skips a barrel with no clear spot instead of forcing one', () => {
    const spots = planBarrels({ wave: 1, area: AREA, player: PLAYER, occluded: () => true });
    expect(spots).toEqual([]);
  });
});

describe('the chain', () => {
  const line = () => [0, 1, 2].map((i) => makeBarrel(200 + i * 80, 300));

  it('a hit lights a barrel once and it blows after hitFuseSteps steps', () => {
    const b = makeBarrel(100, 100);
    expect(hitBarrel(b)).toBe(true);
    expect(hitBarrel(b)).toBe(false); // already lit
    const barrels = [b];
    for (let i = 1; i < B.hitFuseSteps; i++) expect(stepBarrels(barrels)).toEqual([]);
    expect(stepBarrels(barrels)).toEqual([b]);
    expect(b.state).toBe('blown');
    expect(stepBarrels(barrels)).toEqual([]); // never again
  });

  it('a blast lights idle barrels inside its radius only', () => {
    const near = makeBarrel(100 + B.blastRadius, 100);
    const far = makeBarrel(100 + B.blastRadius + 1, 100);
    const lit = igniteNear([near, far], 100, 100, B.blastRadius, B.chainFuseSteps);
    expect(lit).toEqual([near]);
    expect(far.state).toBe('idle');
  });

  it('runs a 3-barrel chain with each blast one chainFuseSteps apart, each once', () => {
    const barrels = line();
    hitBarrel(barrels[0]);
    const blastStep = [];
    const blastCount = new Map();
    for (let step = 1; step <= 200; step++) {
      for (const b of stepBarrels(barrels)) {
        blastStep.push(step);
        blastCount.set(b, (blastCount.get(b) || 0) + 1);
        igniteNear(barrels, b.x, b.y, B.blastRadius, B.chainFuseSteps);
      }
    }
    expect(blastStep).toEqual([
      B.hitFuseSteps,
      B.hitFuseSteps + B.chainFuseSteps,
      B.hitFuseSteps + 2 * B.chainFuseSteps,
    ]);
    expect([...blastCount.values()]).toEqual([1, 1, 1]);
  });

  it('is bounded: a packed cluster blows every barrel exactly once and then stops', () => {
    const barrels = Array.from({ length: 12 }, (_, i) => makeBarrel(300 + (i % 4) * 20, 300 + i));
    hitBarrel(barrels[5]);
    let blasts = 0;
    let quietSince = 0;
    for (let step = 1; step <= 500; step++) {
      const due = stepBarrels(barrels);
      blasts += due.length;
      for (const b of due) igniteNear(barrels, b.x, b.y, B.blastRadius, B.chainFuseSteps);
      quietSince = due.length ? 0 : quietSince + 1;
    }
    expect(blasts).toBe(12);
    expect(quietSince).toBeGreaterThan(400);
    expect(barrels.every((b) => b.state === 'blown')).toBe(true);
  });

  it('a barrel lit during a step keeps its full fuse', () => {
    const [a, b] = [makeBarrel(0, 0), makeBarrel(10, 0)];
    lightBarrel(a, 1);
    const due = stepBarrels([a, b]);
    igniteNear([a, b], 0, 0, B.blastRadius, B.chainFuseSteps);
    expect(due).toEqual([a]);
    expect(b.fuse).toBe(B.chainFuseSteps);
  });

  it('the fuse has no clock: the module and the barrel scene code never read one', () => {
    const lib = readFileSync('src/barrels.js', 'utf8');
    expect(lib).not.toMatch(/Date\.now|performance\.now|time\.now|delayedCall|setTimeout/);
    const scene = readFileSync('src/scenes/GameScene.js', 'utf8');
    const a = scene.indexOf('  initBarrels() {');
    const body = scene.slice(a, scene.indexOf('// ── Colour splats'));
    expect(body.replace(/this\.barrelSalt = .*\n/, '')).not.toMatch(
      /time\.now|delayedCall|addEvent|tweens/,
    );
  });
});

describe('swept shot test', () => {
  it('catches a fast shot that crosses the barrel between two steps', () => {
    expect(nearSegment(100, 100, 40, 100, 160, 100, B.bodyRadius)).toBe(true);
    expect(nearSegment(100, 140, 40, 100, 160, 100, B.bodyRadius)).toBe(false);
  });
});

describe('damage', () => {
  it('a boss takes less than an enemy, and it is a small fixed amount', () => {
    expect(blastDamage(false)).toBe(B.damage);
    expect(blastDamage(true)).toBe(B.bossDamage);
    expect(B.bossDamage).toBeLessThan(B.damage);
    expect(B.bossDamage).toBeLessThanOrEqual(2);
  });

  function blastScene(enemies, barrels) {
    return {
      barrels,
      barrelStats: { placed: 0, blasts: 0, kills: 0, steps: 0 },
      wave: 3,
      enemies: { getChildren: () => enemies },
      spawnExplosion: vi.fn(),
      cameras: { main: { shake: vi.fn(), flash: vi.fn() } },
      damagePlayer: vi.fn(),
      recordTestEvent: vi.fn(),
      player: { sprite: { x: 400, y: 300 } },
      damageEnemy: vi.fn((e, _x, _y, amount) => {
        e.hp -= amount;
        if (e.hp <= 0) e.active = false;
        return amount;
      }),
      damageBoss: vi.fn((e, _x, _y, amount) => {
        e.hp -= amount;
        return amount;
      }),
    };
  }

  it('hits enemies in the radius, spares those outside, caps the boss, never the player', () => {
    const inside = { active: true, type: 'swarmer', x: 100 + B.blastRadius - 1, y: 100, hp: 5 };
    const outside = { active: true, type: 'swarmer', x: 100 + B.blastRadius + 5, y: 100, hp: 5 };
    const boss = { active: true, type: 'boss', x: 100, y: 100 + B.blastRadius + 20, hp: 100 };
    const b = makeBarrel(100, 100);
    b.state = 'blown';
    const scene = blastScene([inside, outside, boss], [b]);
    GameScene.prototype.explodeBarrel.call(scene, b);
    expect(scene.spawnExplosion).toHaveBeenCalledWith(100, 100, B.blastRadius);
    expect(inside.active).toBe(false);
    expect(outside.hp).toBe(5);
    expect(scene.damageBoss).toHaveBeenCalledWith(boss, 100, 100, B.bossDamage, false);
    expect(boss.hp).toBe(100 - B.bossDamage);
    expect(scene.damagePlayer).not.toHaveBeenCalled();
    expect(scene.barrelStats).toMatchObject({ blasts: 1, kills: 1 });
  });

  it('lights neighbours in its radius when it blows', () => {
    const a = makeBarrel(100, 100);
    const near = makeBarrel(160, 100);
    a.state = 'blown';
    GameScene.prototype.explodeBarrel.call(blastScene([], [a, near]), a);
    expect(near.state).toBe('lit');
  });

  it('the explode code never damages the player', () => {
    const scene = readFileSync('src/scenes/GameScene.js', 'utf8');
    const a = scene.indexOf('  explodeBarrel(b) {');
    const body = scene.slice(a, scene.indexOf('\n  }\n', a));
    expect(body).not.toMatch(/damagePlayer|player\./);
  });
});

describe('where they do not appear', () => {
  it('placeBarrels does nothing in the tutorial or the demo', () => {
    for (const flag of ['tutorial', 'demo']) {
      const scene = {
        barrels: [],
        barrelStats: { placed: 0 },
        [flag]: true,
        game: { renderer: {} },
        clearBarrels: vi.fn(),
        add: { image: vi.fn() },
        recordTestEvent: vi.fn(),
      };
      GameScene.prototype.placeBarrels.call(scene, 1);
      expect(scene.add.image).not.toHaveBeenCalled();
      expect(scene.barrelStats.placed).toBe(0);
    }
  });
});
