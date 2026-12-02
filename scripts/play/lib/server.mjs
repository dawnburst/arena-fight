// Builds the production bundle and serves it with `vite preview` for the play
// harness (same base path as GitHub Pages: /arena-fight/).

import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const BASE_PATH = '/arena-fight/';

// Run Vite's own entry with this Node, not through `npx`: killing an npx
// wrapper leaves the real server running, and an orphaned preview blocks the
// next harness run.
const VITE_BIN = fileURLToPath(new URL('../../../node_modules/vite/bin/vite.js', import.meta.url));

export function buildGame() {
  const r = spawnSync(process.execPath, [VITE_BIN, 'build', '--logLevel', 'error'], {
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'production' },
  });
  if (r.status !== 0) throw new Error('vite build failed');
}

// Starts `vite preview` on `port` and resolves to { url, stop }.
// `--bypass-lock`: Vite 8 allows one preview per project by default, but the
// harness may run several (smoke and a triage run, each on its own port).
export async function startPreview(port = 4310) {
  const child = spawn(
    process.execPath,
    [VITE_BIN, 'preview', '--port', String(port), '--strictPort', '--bypass-lock'],
    {
      stdio: ['ignore', 'ignore', 'pipe'],
      env: { ...process.env, NODE_ENV: 'production' },
      detached: true, // own process group, so stop() takes down every child
    },
  );
  let stderr = '';
  child.stderr.on('data', (d) => {
    stderr += d;
  });
  const stop = () => {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      // already gone
    }
  };
  process.once('exit', stop);
  const url = `http://localhost:${port}${BASE_PATH}`;
  try {
    await waitForUrl(url, 30_000, child);
  } catch (err) {
    stop();
    throw new Error(`${err.message}${stderr ? `\n${stderr.trim()}` : ''}`);
  }
  return { url, stop };
}

async function waitForUrl(url, timeoutMs, child) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (child.exitCode !== null) throw new Error(`preview server exited (${child.exitCode})`);
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`preview server did not start: ${url}`);
}
