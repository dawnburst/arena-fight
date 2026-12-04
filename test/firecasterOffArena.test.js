import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
import GameScene from '../src/scenes/GameScene.js';

vi.mock('phaser', () => {
  class Scene {}
  const stub = { Scene, Math: { Between: (a) => a }, Display: {}, Utils: {} };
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
const DT = 16;

beforeEach(() => {
  // updateFirecaster flips strafeDir when Math.random() < 0.004. Stub it with a fixed
  // schedule: a flip every 60th call (about one per second at 60 fps), so the strafe
  // wanders back and forth as it does in play but the run is deterministic.
  let calls = 0;
  vi.spyOn(Math, 'random').mockImplementation(() => (++calls % 60 === 0 ? 0 : 0.5));
});
afterEach(() => vi.restoreAllMocks());

function makeEnemy(start, extra = {}) {
  const enemy = {
    ...start,
    speed: 52,
    strafeDir: 1,
    windupEndsAt: 0,
    nextFireAt: Number.POSITIVE_INFINITY,
    nextShotAt: Number.POSITIVE_INFINITY,
    aimEndsAt: 0,
    vx: 0,
    vy: 0,
    body: {
      setVelocity(vx, vy) {
        enemy.vx = vx;
        enemy.vy = vy;
      },
    },
    setTint() {},
    clearTint() {},
    ...extra,
  };
  return enemy;
}

function makeScene() {
  const scene = {
    arenaW: 800,
    arenaH: 600,
    fireEnemyFireball() {},
    fireEnemyShot() {},
  };
  scene.keepRange = P.keepRange;
  scene.enemyInwardVelocity = P.enemyInwardVelocity;
  return scene;
}

// Integrates `step(scene, enemy, player, t)` for `ms`, moving the player via `move`.
function simulate(step, enemy, player, ms, move = () => {}, onFrame = () => {}) {
  const scene = makeScene();
  for (let t = 0; t < ms; t += DT) {
    move(player, t);
    step(scene, enemy, player, t);
    enemy.x += (enemy.vx * DT) / 1000;
    enemy.y += (enemy.vy * DT) / 1000;
    onFrame(enemy, t);
  }
  return enemy;
}

const firecaster = (scene, e, p, t) => P.updateFirecaster.call(scene, e, p.x, p.y, t);
const sniper = (scene, e, p, t) => P.updateSniper.call(scene, e, p.x, p.y, t);
const healerRange = (scene, e, p) =>
  P.keepRange.call(scene, e, p.x, p.y, CFG.healer.minRange, CFG.healer.minRange + 90, e.speed);
const summonerRange = (scene, e, p) =>
  P.keepRange.call(scene, e, p.x, p.y, CFG.summoner.minRange, CFG.summoner.minRange + 110, e.speed);

describe('firecaster outside the arena', () => {
  it('comes back inside within 10 s when the player is in its firing band', () => {
    const e = simulate(firecaster, makeEnemy({ x: 400, y: -120 }), { x: 400, y: 110 }, 10_000);
    expect(e.y).toBeGreaterThan(0);
  });

  it('does not retreat further out when the player walks up to the edge under it', () => {
    const e = simulate(
      firecaster,
      makeEnemy({ x: 400, y: -120 }),
      { x: 400, y: 110 },
      10_000,
      (p) => {
        p.y = Math.max(20, p.y - (220 * DT) / 1000); // player walks north at 220 px/s
      },
    );
    expect(e.y).toBeGreaterThan(0);
  });

  it('comes back inside within 30 s while the player wanders the top half', () => {
    let seed = 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    let tx = 400;
    let ty = 150;
    const e = simulate(
      firecaster,
      makeEnemy({ x: 400, y: -120 }),
      { x: 400, y: 150 },
      30_000,
      (p, t) => {
        if (t % 1500 < DT) {
          tx = 40 + rnd() * 720;
          ty = 20 + rnd() * 260;
        }
        const dx = tx - p.x;
        const dy = ty - p.y;
        const d = Math.hypot(dx, dy) || 1;
        const step = Math.min(d, (220 * DT) / 1000);
        p.x += (dx / d) * step;
        p.y += (dy / d) * step;
      },
    );
    expect(e.y).toBeGreaterThan(0);
  });

  it('does not start a windup while outside the arena, but does once inside', () => {
    const scene = makeScene();
    const out = makeEnemy({ x: 400, y: -120 }, { nextFireAt: 0 });
    P.updateFirecaster.call(scene, out, 400, 110, 100);
    expect(out.windupEndsAt).toBe(0);

    const inside = makeEnemy({ x: 400, y: 200 }, { nextFireAt: 0 });
    P.updateFirecaster.call(scene, inside, 400, 400, 100);
    expect(inside.windupEndsAt).toBeGreaterThan(0);
  });
});

describe('keepRange users outside the arena', () => {
  it('sniper off the top edge with the player at the near edge re-enters within 10 s', () => {
    const e = simulate(
      sniper,
      makeEnemy({ x: 400, y: -120, speed: 42 }),
      { x: 400, y: 60 },
      10_000,
    );
    expect(e.y).toBeGreaterThan(0);
  });

  it('healer off the top edge with the player at the near edge re-enters within 5 s', () => {
    const e = simulate(
      healerRange,
      makeEnemy({ x: 400, y: -120, speed: 48 }),
      { x: 400, y: 20 },
      5_000,
    );
    expect(e.y).toBeGreaterThan(0);
  });

  it('summoner off the left edge with the player at the near edge re-enters within 10 s', () => {
    const e = simulate(
      summonerRange,
      makeEnemy({ x: -120, y: 300, speed: 44 }),
      { x: 20, y: 300 },
      10_000,
    );
    expect(e.x).toBeGreaterThan(0);
  });

  it('keepRange still returns dx, dy, len, nx, ny', () => {
    const scene = makeScene();
    const e = makeEnemy({ x: 100, y: 100 });
    const r = P.keepRange.call(scene, e, 100, 200, 10, 20, 52);
    expect(r).toEqual({ dx: 0, dy: 100, len: 100, nx: 0, ny: 1 });
  });
});

describe('enemies fully inside the inset keep their original steering', () => {
  const positions = [
    [400, 300],
    [60, 60],
    [740, 540],
    [40, 300],
    [400, 40],
  ];
  const offsets = [
    [0, 50], // retreat band
    [-100, 0],
    [0, 200], // strafe band
    [150, -150],
    [0, 400], // approach band
    [-500, 20],
  ];

  it('updateFirecaster velocities match the pre-fix formula', () => {
    const scene = makeScene();
    const fc = CFG.firecaster;
    for (const [ex, ey] of positions) {
      for (const [ox, oy] of offsets) {
        for (const strafeDir of [1, -1]) {
          const e = makeEnemy({ x: ex, y: ey }, { strafeDir });
          P.updateFirecaster.call(scene, e, ex + ox, ey + oy, 0);
          const len = Math.hypot(ox, oy) || 1;
          const nx = ox / len;
          const ny = oy / len;
          let vx;
          let vy;
          if (len > fc.maxRange) [vx, vy] = [nx * 52, ny * 52];
          else if (len < fc.minRange) [vx, vy] = [-nx * 52, -ny * 52];
          else [vx, vy] = [-ny * fc.strafeSpeed * strafeDir, nx * fc.strafeSpeed * strafeDir];
          expect(e.vx).toBeCloseTo(vx, 9);
          expect(e.vy).toBeCloseTo(vy, 9);
        }
      }
    }
  });

  it('keepRange velocities match the pre-fix formula', () => {
    const scene = makeScene();
    for (const [ex, ey] of positions) {
      for (const [ox, oy] of offsets) {
        const e = makeEnemy({ x: ex, y: ey });
        P.keepRange.call(scene, e, ex + ox, ey + oy, 175, 265, 48);
        const len = Math.hypot(ox, oy) || 1;
        const nx = ox / len;
        const ny = oy / len;
        let vx;
        let vy;
        if (len > 265) [vx, vy] = [nx * 48, ny * 48];
        else if (len < 175) [vx, vy] = [-nx * 48, -ny * 48];
        else [vx, vy] = [-ny * 48 * 0.55, nx * 48 * 0.55];
        expect(e.vx).toBeCloseTo(vx, 9);
        expect(e.vy).toBeCloseTo(vy, 9);
      }
    }
  });
});

describe('corner behaviour', () => {
  it('a cornered firecaster with the player on top of it settles without oscillating', () => {
    const samples = [];
    const e = simulate(
      firecaster,
      makeEnemy({ x: 60, y: 60 }),
      { x: 110, y: 110 },
      12_000,
      () => {},
      (en, t) => {
        if (t >= 6_000) samples.push({ x: en.x, y: en.y });
      },
    );
    // Never leaves the inset by more than one frame of travel.
    expect(e.x).toBeGreaterThan(40 - 2);
    expect(e.y).toBeGreaterThan(40 - 2);
    // Settled: over the last 6 s the position range stays tiny (no sustained oscillation).
    const xs = samples.map((s) => s.x);
    const ys = samples.map((s) => s.y);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(3);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(3);
  });

  it('an enemy starting outside a corner re-enters and stays inside the inset', () => {
    let minAfter = Number.POSITIVE_INFINITY;
    simulate(
      firecaster,
      makeEnemy({ x: -100, y: -100 }),
      { x: 120, y: 120 },
      12_000,
      () => {},
      (en, t) => {
        if (t >= 6_000) minAfter = Math.min(minAfter, en.x, en.y);
      },
    );
    expect(minAfter).toBeGreaterThan(40 - 2);
  });
});
