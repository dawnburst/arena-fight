// job.md helpers shared by art:job and art:check (format: scripts/art/job-template.md).

import { execFileSync } from 'node:child_process';
import { dirname, isAbsolute, resolve } from 'node:path';

// One output file per line: `- out: <absolute path> <W>x<H>`
const OUT_LINE = /^\s*[-*]\s*out:\s*(\S.*?)\s+(\d+)\s*x\s*(\d+)\s*$/i;

export function parseOutputs(markdown) {
  const outs = [];
  for (const line of markdown.split(/\r?\n/)) {
    const m = OUT_LINE.exec(line);
    if (m) outs.push({ path: m[1], width: Number(m[2]), height: Number(m[3]) });
  }
  return outs;
}

// Root of the MAIN checkout (Codex works there and `art-work/` is git-ignored),
// even when called from a worktree: the parent of the shared .git directory.
export function mainCheckoutRoot(cwd = process.cwd()) {
  const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], {
    cwd,
    encoding: 'utf8',
  }).trim();
  return dirname(common);
}

export function resolveJobDir(arg, root = mainCheckoutRoot()) {
  return isAbsolute(arg) ? resolve(arg) : resolve(root, arg);
}
