#!/usr/bin/env node
// art:check -- verify every output file listed in <job dir>/job.md.
//   npm run art:check -- <job dir> [--max-partial <percent>]
// Per file: exists, exact pixel size, has an alpha channel, the four corner
// pixels fully transparent (no opaque background), and the share of partly
// transparent pixels (alpha 1-249) under a threshold. Exit 0 all ok, 1 any failure.
//
// Threshold: 12 % of all pixels, for NEW art (owner decision 2026-12-30, AF-0119).
// Measured: the AF-0113 Codex test image had ~2 %; accepted AF-0114 skin frames 6-11 %;
// blurry AF-0114 rejects 15-39 %. 12 % separates them. Shipped frames are accepted as
// they are and are not held to it (79 of 384 are over 12 %); art:check on them is
// information only. `--max-partial <percent>` overrides the limit.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseOutputs, resolveJobDir } from './jobFile.mjs';
import { decodePng } from './png.mjs';

export const DEFAULT_MAX_PARTIAL_PCT = 12;

export function checkImage(file, spec, maxPartialPct = DEFAULT_MAX_PARTIAL_PCT) {
  const row = { path: file, size: '-', alpha: '-', corners: '-', partial: '-', failures: [] };
  if (!existsSync(file)) {
    row.failures.push(`missing file ${file}`);
    return row;
  }
  let img;
  try {
    img = decodePng(readFileSync(file));
  } catch (e) {
    row.failures.push(`${file}: cannot read PNG (${e.message})`);
    return row;
  }
  const { width, height, hasAlpha, alpha } = img;
  row.size = `${width}x${height}`;
  if (width !== spec.width || height !== spec.height) {
    row.failures.push(
      `${file}: wrong size ${width}x${height}, expected ${spec.width}x${spec.height}`,
    );
  }
  row.alpha = hasAlpha ? 'yes' : 'no';
  if (!hasAlpha) {
    row.failures.push(`${file}: no alpha channel (not RGBA)`);
    return row;
  }
  const corners = [0, width - 1, (height - 1) * width, height * width - 1].map((i) => alpha[i]);
  const cornersOk = corners.every((a) => a === 0);
  row.corners = cornersOk ? 'clear' : 'opaque';
  if (!cornersOk) {
    row.failures.push(`${file}: opaque background, corner alpha ${corners.join('/')} (expected 0)`);
  }
  let partial = 0;
  for (const a of alpha) if (a >= 1 && a <= 249) partial++;
  const pct = (partial / alpha.length) * 100;
  row.partial = `${pct.toFixed(1)}%`;
  if (pct > maxPartialPct) {
    row.failures.push(
      `${file}: ${pct.toFixed(1)}% partly transparent pixels (alpha 1-249), limit ${maxPartialPct}%`,
    );
  }
  return row;
}

export function checkJob(jobDir, maxPartialPct = DEFAULT_MAX_PARTIAL_PCT) {
  const jobFile = join(jobDir, 'job.md');
  if (!existsSync(jobFile)) return { error: `no job.md in ${jobDir}`, rows: [] };
  const outs = parseOutputs(readFileSync(jobFile, 'utf8'));
  if (outs.length === 0)
    return { error: 'job.md lists no "- out: <path> <W>x<H>" lines', rows: [] };
  return { error: null, rows: outs.map((o) => checkImage(o.path, o, maxPartialPct)) };
}

export function formatTable(rows) {
  const head = ['file', 'size', 'alpha', 'corners', 'partial', 'result'];
  const body = rows.map((r) => [
    r.path.split('/').slice(-2).join('/'),
    r.size,
    r.alpha,
    r.corners,
    r.partial,
    r.failures.length ? 'FAIL' : 'ok',
  ]);
  const w = head.map((h, i) => Math.max(h.length, ...body.map((b) => b[i].length)));
  const fmt = (cells) => cells.map((c, i) => c.padEnd(w[i])).join('  ');
  return [fmt(head), fmt(w.map((n) => '-'.repeat(n))), ...body.map(fmt)].join('\n');
}

function main() {
  const argv = process.argv.slice(2);
  let dir = null;
  let max = DEFAULT_MAX_PARTIAL_PCT;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--max-partial') max = Number(argv[++i]);
    else if (!dir) dir = argv[i];
  }
  if (!dir || !(max >= 0)) {
    process.stderr.write('usage: npm run art:check -- <job dir> [--max-partial <percent>]\n');
    process.exit(1);
  }
  const { error, rows } = checkJob(resolveJobDir(dir), max);
  if (error) {
    process.stderr.write(`art:check: ${error}\n`);
    process.exit(1);
  }
  process.stdout.write(`${formatTable(rows)}\n`);
  const failures = rows.flatMap((r) => r.failures);
  for (const f of failures) process.stderr.write(`FAIL ${f}\n`);
  process.exit(failures.length ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
