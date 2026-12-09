import { describe, expect, it } from 'vitest';
import { pickGravityWellCenter } from '../src/bossGeometry.js';

const SPAWN = 170;
const MARGIN = 75;
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

function oldPick(px, py, w, h, angle) {
  return {
    x: clamp(px + Math.cos(angle) * SPAWN, MARGIN, w - MARGIN),
    y: clamp(py + Math.sin(angle) * SPAWN, MARGIN, h - MARGIN),
  };
}

function lcg(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('pickGravityWellCenter', () => {
  it('documents the bug: old clamp logic lands 5px from a bottom-left player', () => {
    const c = oldPick(135, 520, 800, 600, Math.PI / 2);
    expect(Math.hypot(c.x - 135, c.y - 520)).toBeLessThan(10);
  });

  const arenas = [
    [800, 600],
    [1300, 600],
    [450, 600],
  ];
  it.each(arenas)('stays >= 90px away and inside the margin box on %ix%i', (w, h) => {
    const players = [
      [14, 14],
      [w - 14, 14],
      [14, h - 14],
      [w - 14, h - 14],
      [135, h - 80],
      [w / 2, h / 2],
    ];
    const random = lcg(7);
    for (const [px, py] of players) {
      for (let i = 0; i < 500; i++) {
        const c = pickGravityWellCenter({
          px,
          py,
          arenaW: w,
          arenaH: h,
          spawnDist: SPAWN,
          margin: MARGIN,
          random,
        });
        expect(Math.hypot(c.x - px, c.y - py)).toBeGreaterThanOrEqual(90);
        expect(c.x).toBeGreaterThanOrEqual(MARGIN);
        expect(c.x).toBeLessThanOrEqual(w - MARGIN);
        expect(c.y).toBeGreaterThanOrEqual(MARGIN);
        expect(c.y).toBeLessThanOrEqual(h - MARGIN);
      }
    }
  });

  it('is exactly spawnDist away in the open field, with a single draw', () => {
    let draws = 0;
    const c = pickGravityWellCenter({
      px: 400,
      py: 300,
      arenaW: 800,
      arenaH: 600,
      spawnDist: SPAWN,
      margin: MARGIN,
      random: () => {
        draws++;
        return 0.3;
      },
    });
    expect(draws).toBe(1);
    expect(Math.hypot(c.x - 400, c.y - 300)).toBeCloseTo(SPAWN, 6);
  });

  it('rejects the downward angle that the old code clamped to 5px', () => {
    const seq = [0.25, 0.75];
    const c = pickGravityWellCenter({
      px: 135,
      py: 520,
      arenaW: 800,
      arenaH: 600,
      spawnDist: SPAWN,
      margin: MARGIN,
      random: () => seq.shift() ?? 0.75,
    });
    expect(Math.hypot(c.x - 135, c.y - 520)).toBeCloseTo(SPAWN, 6);
  });
});
