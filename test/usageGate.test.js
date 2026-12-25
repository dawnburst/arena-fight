import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  evaluate,
  FIVE_HOUR_MAX_USED,
  mergeHighWater,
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

describe('usage gate high-water merge', () => {
  const R = NOW + 86400;
  const F = NOW + 3600;
  const st = (seven_day, five_hour) => ({ seven_day, five_hour });
  const w = (used_percentage, resets_at) => ({ used_percentage, resets_at });
  const run = (rl, state) => {
    const m = mergeHighWater(cache(rl), state, NOW);
    return { m, r: evaluate(m.cache, NOW) };
  };

  it('a stale lower weekly reading cannot lower the remembered one', () => {
    expect(run({ seven_day: w(2, R) }, st(w(11, R))).r.weekly).toBe(11);
  });

  it('keeps the five-hour reading when the cache omits it, until it resets', () => {
    expect(run({ seven_day: w(2, R) }, st(undefined, w(12, F))).r.fiveHour).toBe(12);
    const expired = run({ seven_day: w(2, R) }, st(undefined, w(12, NOW)));
    expect(expired.r.fiveHour).toBe(0);
    expect(expired.m.state.five_hour).toBeUndefined();
  });

  it('a later resets_at replaces the state even with a lower value', () => {
    const { r, m } = run({ seven_day: w(3, R + 604800) }, st(w(11, R)));
    expect(r.weekly).toBe(3);
    expect(m.state.seven_day).toEqual(w(3, R + 604800));
  });

  it('an earlier resets_at than an unexpired state does not lower the reading', () => {
    expect(run({ seven_day: w(2, R - 100) }, st(w(11, R))).r.weekly).toBe(11);
  });

  it('a higher raw reading raises the state', () => {
    const { r, m } = run({ seven_day: w(20, R) }, st(w(11, R)));
    expect(r.weekly).toBe(20);
    expect(m.state.seven_day.used_percentage).toBe(20);
  });

  it('effective is never below raw', () => {
    const vals = [0, 2, 11, 60];
    const resets = [NOW - 5, NOW + 100, R, R + 1000];
    const states = [null, {}, 'junk'];
    for (const a of vals)
      for (const ra of resets)
        for (const b of vals) for (const rb of resets) states.push(st(w(a, ra), w(b, rb)));
    for (const state of states) {
      for (const a of vals) {
        for (const ra of resets) {
          const rl = { seven_day: w(a, ra), five_hour: w(a, ra) };
          const raw = evaluate(cache(rl), NOW);
          const eff = evaluate(mergeHighWater(cache(rl), state, NOW).cache, NOW);
          expect(eff.weekly).toBeGreaterThanOrEqual(raw.weekly);
          expect(eff.fiveHour).toBeGreaterThanOrEqual(raw.fiveHour);
        }
      }
    }
  });

  it('null or junk state and cache behave like the plain gate', () => {
    const rl = { seven_day: w(2, R) };
    for (const state of [null, undefined, 'x', 5, []]) {
      expect(mergeHighWater(cache(rl), state, NOW).cache).toEqual(cache(rl));
    }
    expect(mergeHighWater(null, st(w(11, R)), NOW).cache).toBeNull();
    expect(evaluate(mergeHighWater(null, null, NOW).cache, NOW).code).toBe(3);
    expect(evaluate(mergeHighWater({ capturedAt: 1 }, null, NOW).cache, NOW).reason).toBe(
      'invalid',
    );
  });

  it('does not mutate its inputs', () => {
    const c = cache({ seven_day: w(2, R) });
    const s = st(w(11, R));
    const cs = JSON.stringify(c);
    const ss = JSON.stringify(s);
    mergeHighWater(c, s, NOW);
    expect(JSON.stringify(c)).toBe(cs);
    expect(JSON.stringify(s)).toBe(ss);
  });
});

describe('usage gate CLI state handling', () => {
  const script = resolve('scripts/autodev/usage-gate.mjs');
  const cli = (dir, rl, statePath) => {
    const now = Math.floor(Date.now() / 1000);
    const cachePath = join(dir, 'cache.json');
    writeFileSync(cachePath, JSON.stringify({ capturedAt: now, rate_limits: rl(now) }));
    return spawnSync(process.execPath, [script], {
      env: { ...process.env, AUTODEV_USAGE_CACHE: cachePath, AUTODEV_USAGE_STATE: statePath },
      encoding: 'utf8',
    });
  };
  // A fixed reset time, so repeated runs stay in the same window.
  const resetAt = Math.floor(Date.now() / 1000) + 86400;
  const weekly2 = () => ({ seven_day: { used_percentage: 2, resets_at: resetAt } });

  it('writes the state file, and a remembered higher reading wins', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gate-'));
    const statePath = join(dir, 's.json');
    const res = cli(dir, weekly2, statePath);
    expect(res.status).toBe(0);
    expect(JSON.parse(readFileSync(statePath, 'utf8')).seven_day.used_percentage).toBe(2);
    const hi = () => ({ seven_day: { used_percentage: 60, resets_at: resetAt } });
    expect(cli(dir, hi, statePath).status).toBe(2);
    const again = cli(dir, weekly2, statePath);
    expect(again.status).toBe(2);
    expect(JSON.parse(again.stdout).weekly).toBe(60);
    rmSync(dir, { recursive: true });
  });

  it('an unwritable state path does not add an exit path', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gate-'));
    writeFileSync(join(dir, 'file'), 'x'); // a file where a directory is needed
    const res = cli(dir, weekly2, join(dir, 'file', 'sub', 's.json'));
    expect(res.status).toBe(0);
    expect(JSON.parse(res.stdout).ok).toBe(true);
    rmSync(dir, { recursive: true });
  });

  it('a corrupt state file is ignored', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gate-'));
    const statePath = join(dir, 's.json');
    writeFileSync(statePath, '{not json');
    expect(cli(dir, weekly2, statePath).status).toBe(0);
    rmSync(dir, { recursive: true });
  });
});

describe('mergeHighWater keeps the later resets_at', () => {
  it('a higher raw reading with an earlier resets_at does not move the memory backwards', () => {
    const now = 1_000;
    const R = 10_000;
    const first = mergeHighWater(
      { capturedAt: now, rate_limits: { seven_day: { used_percentage: 20, resets_at: R - 100 } } },
      { seven_day: { used_percentage: 11, resets_at: R } },
      now,
    );
    expect(first.cache.rate_limits.seven_day.used_percentage).toBe(20);
    expect(first.state.seven_day.resets_at).toBe(R);
    const second = mergeHighWater(
      { capturedAt: now, rate_limits: { seven_day: { used_percentage: 2, resets_at: R } } },
      first.state,
      now,
    );
    expect(second.cache.rate_limits.seven_day.used_percentage).toBe(20);
  });
});
