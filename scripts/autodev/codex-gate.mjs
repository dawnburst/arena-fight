#!/usr/bin/env node
// Codex usage gate (docs/autodev/DESIGN.md §9.1, D23): no new art job while the
// Codex weekly usage is >= 50 %. Reads the figure through the Codex app-server
// (JSON-RPC over stdio): initialize, initialized, account/rateLimits/read.
// Exit codes:
//   0 -> proceed            {"ok":true,"weekly":N,"fiveHour":N,"resetsAt":<unix>,...}
//   2 -> wait for the reset {"ok":false,"reason":"weekly",...,"resetsAt":<unix>}
//   3 -> unreadable         {"ok":false,"reason":"unreadable","detail":"..."}

import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const CODEX_WEEKLY_MAX_USED = 50; // start no job at or above this
export const WEEK_MINS = 10080;
export const TIMEOUT_MS = 20_000;

// Pure: turn an `account/rateLimits/read` result into a decision.
export function evaluateRateLimits(result, now, max = CODEX_WEEKLY_MAX_USED) {
  const snap = result?.rateLimitsByLimitId?.codex ?? result?.rateLimits;
  if (!snap || typeof snap !== 'object')
    return { code: 3, ok: false, reason: 'unreadable', detail: 'no rate limits in response' };
  const wins = [snap.primary, snap.secondary].filter((w) => w && typeof w.usedPercent === 'number');
  const weekly = wins.find((w) => w.windowDurationMins === WEEK_MINS);
  if (!weekly)
    return { code: 3, ok: false, reason: 'unreadable', detail: 'no weekly window in response' };
  const five = wins.find((w) => w !== weekly);
  // A window whose reset time has passed has rolled over.
  const used = (w) => (typeof w.resetsAt === 'number' && w.resetsAt <= now ? 0 : w.usedPercent);
  const out = { ok: used(weekly) < max, weekly: used(weekly) };
  if (five) out.fiveHour = used(five);
  if (typeof weekly.resetsAt === 'number') {
    out.resetsAt = weekly.resetsAt;
    out.resetsAtIso = new Date(weekly.resetsAt * 1000).toISOString();
  }
  if (!out.ok) out.reason = 'weekly';
  return { code: out.ok ? 0 : 2, ...out };
}

// Spawn `codex app-server`, do the handshake, read the limits, kill the child.
export function readRateLimits({
  cmd = 'codex',
  args = ['app-server', '--listen', 'stdio://'],
  timeoutMs = TIMEOUT_MS,
} = {}) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'ignore'] });
    } catch (e) {
      reject(e);
      return;
    }
    let buf = '';
    let settled = false;
    const done = (fn, v) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.kill();
      fn(v);
    };
    const timer = setTimeout(
      () => done(reject, new Error(`no answer from codex app-server within ${timeoutMs} ms`)),
      timeoutMs,
    );
    const send = (o) => child.stdin.write(`${JSON.stringify(o)}\n`);
    child.on('error', (e) => done(reject, e));
    child.on('exit', (c) =>
      done(reject, new Error(`codex app-server exited (${c}) before answering`)),
    );
    child.stdout.on('data', (d) => {
      buf += d;
      let i = buf.indexOf('\n');
      while (i >= 0) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 1);
        i = buf.indexOf('\n');
        let msg;
        try {
          msg = JSON.parse(line);
        } catch {
          continue;
        }
        if (msg.id === 1) {
          if (msg.error) return done(reject, new Error(`initialize: ${msg.error.message}`));
          send({ method: 'initialized' });
          send({ id: 2, method: 'account/rateLimits/read' });
        } else if (msg.id === 2) {
          if (msg.error)
            return done(reject, new Error(`account/rateLimits/read: ${msg.error.message}`));
          return done(resolve, msg.result);
        }
      }
    });
    send({
      id: 1,
      method: 'initialize',
      params: { clientInfo: { name: 'arena-fight-codex-gate', version: '1' } },
    });
  });
}

async function main() {
  let r;
  try {
    r = evaluateRateLimits(await readRateLimits(), Math.floor(Date.now() / 1000));
  } catch (e) {
    r = { code: 3, ok: false, reason: 'unreadable', detail: String(e.message || e) };
  }
  const { code, ...out } = r;
  process.stdout.write(`${JSON.stringify(out)}\n`);
  process.exit(code);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
