import { describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
import GameScene from '../src/scenes/GameScene.js';

vi.mock('phaser', () => {
  class Scene {}
  const stub = {
    Scene,
    Math: {
      Between: (a, b) => a + Math.floor(Math.random() * (b - a + 1)),
      Clamp: (v, lo, hi) => Math.min(hi, Math.max(lo, v)),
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
const MIN = CFG.teleporter.blinkMinDistance;
const MAX = CFG.teleporter.blinkMaxDistance;

// Small seeded PRNG so the run is deterministic.
function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeEnemy(x, y) {
  return {
    x,
    y,
    speed: 40,
    windupEndsAt: 0,
    blinkAt: 0,
    body: { setVelocity() {} },
    setTint() {},
    clearTint() {},
  };
}

// Pins the player and keeps 3 teleporters alive for `seconds` of game time;
// returns every arrival distance and position.
function simulate(arenaW, arenaH, px, py, seconds = 60) {
  vi.spyOn(Math, 'random').mockImplementation(lcg(1234 + arenaW + px * 7 + py));
  const scene = { arenaW, arenaH, chasePlayer() {}, updateTeleporter: P.updateTeleporter };
  const enemies = [makeEnemy(100, 100), makeEnemy(300, 200), makeEnemy(500, 400)];
  const arrivals = [];
  for (let now = 0; now < seconds * 1000; now += 16) {
    for (const e of enemies) {
      const wasWindup = e.windupEndsAt > 0;
      scene.updateTeleporter(e, px, py, now);
      if (wasWindup && e.windupEndsAt === 0) {
        arrivals.push({ d: Math.hypot(e.x - px, e.y - py), x: e.x, y: e.y });
      }
    }
  }
  vi.restoreAllMocks();
  return arrivals;
}

const VIEWPORTS = [
  [800, 600],
  [1067, 600],
];

describe('teleporter blink arrival', () => {
  for (const [w, h] of VIEWPORTS) {
    const spots = {
      centre: [w / 2, h / 2],
      'wall 20px': [20, h / 2],
      'wall 40px': [40, h / 2],
      'corner (40,40)': [40, 40],
      'far corner': [w - 40, h - 40],
    };
    for (const [name, [px, py]] of Object.entries(spots)) {
      it(`never lands on the player: ${name} at ${w}x${h}`, () => {
        const arrivals = simulate(w, h, px, py);
        expect(arrivals.length).toBeGreaterThan(30);
        for (const a of arrivals) {
          expect(a.d).toBeGreaterThanOrEqual(MIN - 1);
          expect(a.x).toBeGreaterThanOrEqual(32);
          expect(a.x).toBeLessThanOrEqual(w - 32);
          expect(a.y).toBeGreaterThanOrEqual(32);
          expect(a.y).toBeLessThanOrEqual(h - 32);
        }
      });
    }
    it(`keeps the blink range away from walls at ${w}x${h}`, () => {
      const arrivals = simulate(w, h, w / 2, h / 2);
      for (const a of arrivals) {
        expect(a.d).toBeGreaterThanOrEqual(MIN - 1);
        expect(a.d).toBeLessThanOrEqual(MAX + 1);
      }
    });
  }
});
