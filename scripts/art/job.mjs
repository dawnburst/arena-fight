#!/usr/bin/env node
// art:job -- send one art job to the owner's Codex session and wait for DONE.txt.
// Procedure: docs/autodev/DESIGN.md §9.1 (D23). Usage:
//   npm run art:job -- <job dir> [--timeout <minutes>]
// Exit codes: 0 DONE.txt present (printed) | 2 timeout | 3 session not found / queue failed
// | 1 usage error (no job.md).

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { resolveJobDir } from './jobFile.mjs';

export const CODEX_SESSION = 'Arena Fight Codex';
export const DEFAULT_TIMEOUT_MIN = 15;
export const POLL_MS = 5000;

export function defaultExec(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 60_000 });
  return {
    status: r.status ?? (r.error ? 127 : 1),
    stdout: r.stdout || '',
    stderr: r.stderr || '',
  };
}

const realSleep = (ms) => new Promise((r) => setTimeout(r, ms));

// All side effects are injectable so tests never touch codex or the clock.
export async function runJob(jobDir, opts = {}) {
  const {
    timeoutMs = DEFAULT_TIMEOUT_MIN * 60_000,
    pollMs = POLL_MS,
    exec = defaultExec,
    sleep = realSleep,
    now = Date.now,
    log = (s) => process.stdout.write(`${s}\n`),
  } = opts;
  const jobFile = join(jobDir, 'job.md');
  const donePath = join(jobDir, 'DONE.txt');

  if (!existsSync(jobFile)) return { code: 1, message: `no job.md in ${jobDir}` };

  // A DONE.txt from an earlier attempt would end the wait at once: clear it.
  rmSync(donePath, { force: true });

  const message = `Art job: read ${jobFile} and do exactly that.`;
  const q = exec('codex', ['queue', '--thread', CODEX_SESSION, '--resume', '--message', message]);
  if (q.status !== 0) {
    const why = (q.stderr || q.stdout || '').trim().split('\n').pop() || `exit ${q.status}`;
    return { code: 3, message: `codex queue failed (session "${CODEX_SESSION}"): ${why}` };
  }
  log(`queued art job for "${CODEX_SESSION}": ${jobFile}`);

  const deadline = now() + timeoutMs;
  for (;;) {
    if (existsSync(donePath)) {
      const text = readFileSync(donePath, 'utf8');
      log(text.trimEnd());
      return { code: 0, message: 'DONE.txt present' };
    }
    if (now() >= deadline) {
      return {
        code: 2,
        message: `timeout after ${Math.round(timeoutMs / 60_000)} min: no DONE.txt in ${jobDir}`,
      };
    }
    await sleep(pollMs);
  }
}

export function parseArgs(argv) {
  const out = { dir: null, timeoutMin: DEFAULT_TIMEOUT_MIN };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--timeout') out.timeoutMin = Number(argv[++i]);
    else if (!out.dir) out.dir = argv[i];
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.dir || !(args.timeoutMin > 0)) {
    process.stderr.write('usage: npm run art:job -- <job dir> [--timeout <minutes>]\n');
    process.exit(1);
  }
  const r = await runJob(resolveJobDir(args.dir), { timeoutMs: args.timeoutMin * 60_000 });
  if (r.code !== 0) process.stderr.write(`art:job: ${r.message}\n`);
  process.exit(r.code);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
