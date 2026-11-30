#!/usr/bin/env node
// Usage gate for the autonomous development loop (docs/autodev/DESIGN.md §6).
//
// Reads the subscription usage that ~/.claude/statusline.sh caches from the
// Claude Code status-line JSON and decides whether the loop may run its next
// phase. Exit codes:
//   0 → proceed            {"ok":true,...}
//   2 → wait until a reset {"ok":false,"reason":"weekly"|"fiveHour","waitUntil":<unix>}
//   3 → unknown / stale    {"ok":false,"reason":"missing"|"stale"|"invalid"}

import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const WEEKLY_MAX_USED = 50; // proceed only while ≤ 50% of the weekly limit is used
export const FIVE_HOUR_MAX_USED = 80; // and ≤ 80% of the 5-hour window
export const STALE_SEC = 600; // cache older than this is treated as unknown
export const RESET_GRACE_SEC = 300; // wake a little after the reset

export const DEFAULT_CACHE_PATH = join(homedir(), '.claude', 'usage-cache.json');

// A window whose reset time has passed has rolled over: treat it as 0% used.
function windowUsed(win, now) {
  if (!win || typeof win.used_percentage !== 'number') return 0;
  if (typeof win.resets_at === 'number' && win.resets_at <= now) return 0;
  return win.used_percentage;
}

// Pure decision function. `cache` is the parsed cache file (or null), `now` is unix seconds.
export function evaluate(cache, now, limits = {}) {
  const weeklyMax = limits.weeklyMaxUsed ?? WEEKLY_MAX_USED;
  const fiveHourMax = limits.fiveHourMaxUsed ?? FIVE_HOUR_MAX_USED;
  const staleSec = limits.staleSec ?? STALE_SEC;

  if (!cache) return { ok: false, code: 3, reason: 'missing' };
  if (typeof cache.capturedAt !== 'number' || typeof cache.rate_limits !== 'object') {
    return { ok: false, code: 3, reason: 'invalid' };
  }
  const age = now - cache.capturedAt;
  if (age > staleSec) return { ok: false, code: 3, reason: 'stale', ageSec: age };

  const rl = cache.rate_limits || {};
  const weekly = windowUsed(rl.seven_day, now);
  const fiveHour = windowUsed(rl.five_hour, now);

  if (weekly > weeklyMax) {
    return {
      ok: false,
      code: 2,
      reason: 'weekly',
      weekly,
      fiveHour,
      waitUntil: (rl.seven_day.resets_at ?? now + 3600) + RESET_GRACE_SEC,
    };
  }
  if (fiveHour > fiveHourMax) {
    return {
      ok: false,
      code: 2,
      reason: 'fiveHour',
      weekly,
      fiveHour,
      waitUntil: (rl.five_hour.resets_at ?? now + 3600) + RESET_GRACE_SEC,
    };
  }
  return { ok: true, code: 0, weekly, fiveHour };
}

export function readCache(path = DEFAULT_CACHE_PATH) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

function main() {
  const path = process.env.AUTODEV_USAGE_CACHE || DEFAULT_CACHE_PATH;
  const result = evaluate(readCache(path), Math.floor(Date.now() / 1000));
  const { code, ...out } = result;
  if (out.waitUntil) out.waitUntilIso = new Date(out.waitUntil * 1000).toISOString();
  process.stdout.write(`${JSON.stringify(out)}\n`);
  process.exit(code);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
