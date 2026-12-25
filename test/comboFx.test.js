import { describe, expect, it } from 'vitest';
import { coinChain, comboSfxPlan, milestoneIndex } from '../src/comboFx.js';
import { CFG } from '../src/config.js';

// AF-0234: pure helpers behind the combo sound plan and the coin pitch chain.

const M = CFG.combo.milestones;
const cap = CFG.combo.effectScaleCap;
const plan = (combo, now, lastPlayedAt = -1e9) =>
  comboSfxPlan({ combo, now, lastPlayedAt, cap, cfg: M });

describe('comboSfxPlan', () => {
  it('plays every step up to the cap, at most once per gap', () => {
    let last = -1e9;
    let t = 0;
    for (let combo = 2; combo <= cap; combo++) {
      t += M.sfxMinGapMs;
      const p = plan(combo, t, last);
      if (combo === 5) continue; // milestone, covered below
      expect(p.play).toBe(true);
      expect(p.rate).toBe(1);
      last = t;
    }
    expect(plan(3, 1000, 950).play).toBe(false); // 50 ms after the last play
    expect(plan(3, 1000, 900).play).toBe(true); // exactly the gap
  });

  it('plays above the cap only on milestones, and pops there', () => {
    for (let combo = cap + 1; combo <= CFG.combo.maxMultiplier; combo++) {
      const p = plan(combo, 5000, 0);
      expect(p.play).toBe(M.steps.includes(combo));
      expect(p.pop).toBe(M.steps.includes(combo));
    }
  });

  it('pitches milestones higher and higher, and ignores the gap for them', () => {
    const rates = M.steps.map((s) => plan(s, 1000, 999).rate);
    for (const [i, r] of rates.entries()) {
      expect(r).toBeGreaterThan(i ? rates[i - 1] : 1);
      expect(plan(M.steps[i], 1000, 999).play).toBe(true);
    }
  });

  it('x5 inside the cap is a milestone too, other steps do not pop', () => {
    expect(plan(5, 0).pop).toBe(true);
    expect(plan(4, 0).pop).toBe(false);
    expect(milestoneIndex(7, M.steps)).toBe(-1);
    expect(milestoneIndex(20, M.steps)).toBe(2);
  });
});

describe('coinChain', () => {
  const C = CFG.coin.chainPitch;
  const idle = { step: 0, lastAt: -1e9 };

  it('rises monotonically inside the window and never passes the cap', () => {
    let s = idle;
    let prev = 0;
    for (let i = 0; i < 40; i++) {
      s = coinChain(s, i * (C.windowMs - 1), C);
      expect(s.rate).toBeGreaterThanOrEqual(prev);
      expect(s.rate).toBeLessThanOrEqual(C.maxRate);
      prev = s.rate;
    }
    expect(s.rate).toBe(C.maxRate);
  });

  it('starts at 1 and resets after the gap', () => {
    expect(coinChain(idle, 0, C).rate).toBe(1);
    let s = coinChain(idle, 0, C);
    s = coinChain(s, 100, C);
    expect(s.rate).toBeGreaterThan(1);
    s = coinChain(s, 100 + C.windowMs + 1, C);
    expect(s.rate).toBe(1);
    expect(s.step).toBe(0);
  });

  it('a pickup exactly at the window edge still chains', () => {
    const a = coinChain(idle, 0, C);
    expect(coinChain(a, C.windowMs, C).step).toBe(1);
  });
});
