import { describe, expect, it } from 'vitest';
import { bossProgressed, bossSnapshot } from '../scripts/play/lib/progress.mjs';

const boss = (over = {}) => ({
  variant: 'Warden',
  hp: 100,
  phase: 0,
  shieldUp: true,
  weakPoints: 3,
  shield: 100,
  ...over,
});

describe('bossProgressed', () => {
  it('counts hp loss, phase change, weak-point loss and shield change', () => {
    expect(bossProgressed(boss(), boss({ hp: 90 }))).toBe(true);
    expect(bossProgressed(boss(), boss({ phase: 1 }))).toBe(true);
    expect(bossProgressed(boss(), boss({ weakPoints: 2 }))).toBe(true);
    expect(bossProgressed(boss(), boss({ shieldUp: false }))).toBe(true);
  });

  it('ignores an unchanged boss, healing and a weak-point regrowth', () => {
    expect(bossProgressed(boss(), boss())).toBe(false);
    expect(bossProgressed(boss(), boss({ hp: 120 }))).toBe(false);
    expect(bossProgressed(boss(), boss({ weakPoints: 4 }))).toBe(false);
    expect(bossProgressed(null, boss())).toBe(false);
    expect(bossProgressed(boss(), null)).toBe(false);
  });

  it('counts shield drain alone as progress', () => {
    expect(bossProgressed(boss(), boss({ shield: 83 }))).toBe(true);
  });

  it('a real stall stays flagged: identical snapshots including shield', () => {
    expect(bossProgressed(boss({ shield: 60 }), boss({ shield: 60 }))).toBe(false);
  });

  it('a shield increase alone is not progress', () => {
    expect(bossProgressed(boss({ shield: 60 }), boss({ shield: 80 }))).toBe(false);
  });

  it('a missing shield on either side is not progress and does not throw', () => {
    expect(bossProgressed(boss({ shield: undefined }), boss({ shield: 50 }))).toBe(false);
    expect(bossProgressed(boss({ shield: 50 }), boss({ shield: undefined }))).toBe(false);
    expect(bossProgressed(boss({ shield: undefined }), boss({ shield: undefined }))).toBe(false);
  });

  it('synthetic freeze: a constant boss never resets progress', () => {
    const STUCK_MS = 60_000;
    let lastProgressT = 0;
    let prev = null;
    let stuckAt = null;
    for (let t = 0; t <= 70_000 && stuckAt === null; t += 1000) {
      const cur = boss();
      if (bossProgressed(prev, cur)) lastProgressT = t;
      prev = cur;
      if (t - lastProgressT > STUCK_MS) stuckAt = t;
    }
    expect(stuckAt).toBe(61_000);
  });

  it('snapshots the boss state for the stuck report', () => {
    expect(bossSnapshot(boss())).toEqual(boss());
    expect(bossSnapshot(null)).toBeNull();
  });
});
