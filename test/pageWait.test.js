import { describe, expect, it, vi } from 'vitest';
import { holdKey, pauseCycle, pollUntil } from '../scripts/play/lib/pageWait.mjs';

describe('pollUntil', () => {
  it('resolves true as soon as the check matches', async () => {
    const results = [false, false, true];
    const check = vi.fn(async () => results.shift());
    const settle = vi.fn(async () => {});
    expect(await pollUntil(check, settle, { tries: 5, stepMs: 50 })).toBe(true);
    expect(check).toHaveBeenCalledTimes(3);
    expect(settle).toHaveBeenCalledTimes(2);
    expect(settle).toHaveBeenCalledWith(50);
  });

  it('resolves false after the bounded number of tries', async () => {
    const check = vi.fn(async () => false);
    const settle = vi.fn(async () => {});
    expect(await pollUntil(check, settle, { tries: 4 })).toBe(false);
    expect(check).toHaveBeenCalledTimes(4);
    expect(settle).toHaveBeenCalledTimes(4);
  });

  it('supports want=false and uses defaults', async () => {
    const results = [true, false];
    const check = async () => results.shift();
    const settle = vi.fn(async () => {});
    expect(await pollUntil(check, settle, { want: false })).toBe(true);
    expect(settle).toHaveBeenCalledWith(100);
    expect(await pollUntil(async () => true, settle, { want: false, tries: 2 })).toBe(false);
  });
});

describe('holdKey', () => {
  it('holds the key across a settle before releasing', async () => {
    const log = [];
    const keyboard = {
      down: async (k) => log.push(`down:${k}`),
      up: async (k) => log.push(`up:${k}`),
    };
    const settle = async (ms) => log.push(`settle:${ms}`);
    await holdKey(keyboard, 'Escape', settle);
    expect(log).toEqual(['down:Escape', 'settle:100', 'up:Escape', 'settle:400']);
  });
});

describe('pauseCycle', () => {
  const run = async (shown) => {
    const calls = [];
    const issues = [];
    await pauseCycle({
      hold: async (k) => calls.push(`hold:${k}`),
      waitOverlay: async () => shown,
      capture: async (s) => calls.push(`capture:${s}`),
      issues,
    });
    return { calls, issues };
  };

  it('captures the paused state with no anomaly when the overlay behaves', async () => {
    const { calls, issues } = await run(true);
    expect(calls).toEqual(['hold:Escape', 'capture:game-paused', 'hold:Escape']);
    expect(issues).toEqual([]);
  });

  it('records anomalies when the overlay never shows or never leaves', async () => {
    const { issues } = await run(false);
    expect(issues.map((i) => i.a)).toEqual([
      'pause overlay not shown',
      'pause overlay not dismissed',
    ]);
    expect(issues[0].kind).toBe('anomaly');
  });
});
