#!/usr/bin/env node
// Usage gate for the autonomous development loop (docs/autodev/DESIGN.md §6).
//
// Reads the subscription usage that ~/.claude/statusline.sh caches from the
// Claude Code status-line JSON and decides whether the loop may run its next
// phase. Exit codes:
//   0 → proceed            {"ok":true,...}
//   2 → wait until a reset {"ok":false,"reason":"weekly"|"fiveHour","waitUntil":<unix>}
//   3 → unknown / stale    {"ok":false,"reason":"missing"|"stale"|"invalid"}

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const WEEKLY_MAX_USED = 50; // proceed only while ≤ 50% of the weekly limit is used
export const FIVE_HOUR_MAX_USED = 80; // and ≤ 80% of the 5-hour window
export const STALE_SEC = 600; // cache older than this is treated as unknown
export const RESET_GRACE_SEC = 300; // wake a little after the reset

export const DEFAULT_CACHE_PATH = join(homedir(), '.claude', 'usage-cache.json');
// Repo-local and git-ignored; resolved from this file, not the cwd.
export const DEFAULT_STATE_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '.autodev',
  'usage-high-water.json',
);

const WINDOWS = ['seven_day', 'five_hour'];

const validWin = (w) =>
  !!w && typeof w.used_percentage === 'number' && typeof w.resets_at === 'number';

// Merge one window: the highest reading per resets_at wins while the remembered window is open.
function mergeWindow(raw, mem, now) {
  const live = validWin(mem) && mem.resets_at > now ? mem : null;
  if (!live) return raw;
  if (!raw || typeof raw.used_percentage !== 'number') return { ...live };
  if (typeof raw.resets_at !== 'number') {
    return raw.used_percentage > live.used_percentage
      ? { ...raw, resets_at: live.resets_at }
      : { ...live };
  }
  if (raw.resets_at > live.resets_at) return raw; // a newer window replaces the old one
  // An earlier resets_at cannot lower the reading, but a higher raw one still counts.
  // Keep the later resets_at either way so the memory never moves backwards.
  if (raw.resets_at < live.resets_at)
    return raw.used_percentage > live.used_percentage
      ? { ...raw, resets_at: live.resets_at }
      : { ...live };
  return raw.used_percentage >= live.used_percentage ? raw : { ...live };
}

// Pure. Remembers the highest reading per window and resets_at so a stale status-line writer
// cannot lower it. Returns the cache to evaluate and the state to persist.
export function mergeHighWater(cache, state, now) {
  const prev = state && typeof state === 'object' ? state : {};
  if (
    !cache ||
    typeof cache !== 'object' ||
    !cache.rate_limits ||
    typeof cache.rate_limits !== 'object'
  ) {
    return { cache, state: prev };
  }
  const rl = { ...cache.rate_limits };
  const next = {};
  for (const key of WINDOWS) {
    const merged = mergeWindow(rl[key], prev[key], now);
    if (merged) rl[key] = merged;
    if (validWin(merged) && merged.resets_at > now) {
      next[key] = { used_percentage: merged.used_percentage, resets_at: merged.resets_at };
    }
  }
  return { cache: { ...cache, rate_limits: rl }, state: next };
}

export function readState(path = DEFAULT_STATE_PATH) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

// Atomic (temp file + rename). Failures are swallowed so the gate behaves as it did before.
export function writeState(state, path = DEFAULT_STATE_PATH) {
  try {
    mkdirSync(dirname(path), { recursive: true });
    const tmp = `${path}.${process.pid}.tmp`;
    writeFileSync(tmp, `${JSON.stringify(state)}\n`);
    renameSync(tmp, path);
    return true;
  } catch {
    return false;
  }
}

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
  const statePath = process.env.AUTODEV_USAGE_STATE || DEFAULT_STATE_PATH;
  const now = Math.floor(Date.now() / 1000);
  const raw = readCache(path);
  let effective = raw;
  try {
    const merged = mergeHighWater(raw, readState(statePath), now);
    effective = merged.cache;
    // Only a fresh cache refreshes the memory; a stale file must not.
    if (raw && typeof raw.capturedAt === 'number' && now - raw.capturedAt <= STALE_SEC) {
      writeState(merged.state, statePath);
    }
  } catch {
    effective = raw;
  }
  const result = evaluate(effective, now);
  const { code, ...out } = result;
  if (out.waitUntil) out.waitUntilIso = new Date(out.waitUntil * 1000).toISOString();
  process.stdout.write(`${JSON.stringify(out)}\n`);
  process.exit(code);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
