import { describe, expect, it } from 'vitest';
import { CFG } from '../src/config.js';

// AF-0338: the Firecaster and Bomber windup flashes multiplied a red sprite, so
// the old yellow/orange/red tints barely changed it. Each windup now alternates
// the base look with one dark, desaturated tint that comes from CFG.

const channels = (c) => [(c >> 16) & 0xff, (c >> 8) & 0xff, c & 0xff];

// Damage tint range of GameScene.applyDamageTint: white to (140, 50, 40).
const DAMAGE_FROM = [255, 255, 255];
const DAMAGE_TO = [140, 50, 40];
const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
function nearestDamageTint(color) {
  let best = Infinity;
  for (let t = 0; t <= 100; t++) {
    const c = DAMAGE_FROM.map((v, i) => v + ((DAMAGE_TO[i] - v) * t) / 100);
    best = Math.min(best, dist(channels(color), c));
  }
  return best;
}

describe.each([
  ['firecaster', CFG.firecaster],
  ['bomber', CFG.bomber],
])('%s windup tint', (_name, cfg) => {
  it('comes from CFG as a colour', () => {
    expect(Number.isInteger(cfg.windupTint)).toBe(true);
    expect(cfg.windupTint).toBeGreaterThanOrEqual(0);
    expect(cfg.windupTint).toBeLessThanOrEqual(0xffffff);
  });

  it('is dark and grey: not white, not the blocked-hit grey, not the old colours', () => {
    expect(cfg.windupTint).not.toBe(0xffffff);
    expect(cfg.windupTint).not.toBe(0xb0bec5);
    expect([0xfff176, 0xff7043, 0xff5252]).not.toContain(cfg.windupTint);
    const [r, g, b] = channels(cfg.windupTint);
    expect(Math.max(r, g, b)).toBeLessThanOrEqual(0x66);
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(0x10);
  });

  it('is outside the damage-tint range (even its deepest step)', () => {
    expect(nearestDamageTint(cfg.windupTint)).toBeGreaterThan(60);
  });
});
