import { describe, expect, it } from 'vitest';
import {
  evaluate,
  FIVE_HOUR_MAX_USED,
  RESET_GRACE_SEC,
  STALE_SEC,
  WEEKLY_MAX_USED,
} from '../scripts/autodev/usage-gate.mjs';

const NOW = 1_800_000_000;
const cache = (rate_limits, capturedAt = NOW - 30) => ({ capturedAt, rate_limits });
const win = (used, resetsIn = 3600) => ({ used_percentage: used, resets_at: NOW + resetsIn });

describe('usage gate', () => {
  it('proceeds when both windows are under their limits', () => {
    const r = evaluate(cache({ seven_day: win(16), five_hour: win(6) }), NOW);
    expect(r).toMatchObject({ ok: true, code: 0, weekly: 16, fiveHour: 6 });
  });

  it('proceeds exactly at the limits (limits are inclusive)', () => {
    const r = evaluate(
      cache({ seven_day: win(WEEKLY_MAX_USED), five_hour: win(FIVE_HOUR_MAX_USED) }),
      NOW,
    );
    expect(r.ok).toBe(true);
  });

  it('waits for the weekly reset when weekly usage is over 50%', () => {
    const r = evaluate(cache({ seven_day: win(51, 86400), five_hour: win(5) }), NOW);
    expect(r).toMatchObject({ ok: false, code: 2, reason: 'weekly' });
    expect(r.waitUntil).toBe(NOW + 86400 + RESET_GRACE_SEC);
  });

  it('weekly takes precedence over the five-hour window', () => {
    const r = evaluate(cache({ seven_day: win(70, 86400), five_hour: win(95, 600) }), NOW);
    expect(r.reason).toBe('weekly');
  });

  it('waits for the five-hour reset when only that window is over', () => {
    const r = evaluate(cache({ seven_day: win(20), five_hour: win(81, 1200) }), NOW);
    expect(r).toMatchObject({ ok: false, code: 2, reason: 'fiveHour' });
    expect(r.waitUntil).toBe(NOW + 1200 + RESET_GRACE_SEC);
  });

  it('treats absent windows as 0% used', () => {
    expect(evaluate(cache({}), NOW).ok).toBe(true);
  });

  it('treats a window whose reset already passed as rolled over', () => {
    const r = evaluate(cache({ seven_day: win(99, -10) }), NOW);
    expect(r).toMatchObject({ ok: true, weekly: 0 });
  });

  it('reports missing when there is no cache', () => {
    expect(evaluate(null, NOW)).toMatchObject({ ok: false, code: 3, reason: 'missing' });
  });

  it('reports invalid for a malformed cache', () => {
    expect(evaluate({ foo: 1 }, NOW)).toMatchObject({ code: 3, reason: 'invalid' });
  });

  it('reports stale when the cache is older than the staleness window', () => {
    const r = evaluate(cache({ seven_day: win(1) }, NOW - STALE_SEC - 1), NOW);
    expect(r).toMatchObject({ ok: false, code: 3, reason: 'stale' });
  });

  it('accepts custom limits', () => {
    const r = evaluate(cache({ seven_day: win(40) }), NOW, { weeklyMaxUsed: 30 });
    expect(r.reason).toBe('weekly');
  });
});
