// Builds the production bundle and serves it with `vite preview` for the play
// harness (same base path as GitHub Pages: /arena-fight/).

import { spawn, spawnSync } from 'node:child_process';

export const BASE_PATH = '/arena-fight/';

export function buildGame() {
  const r = spawnSync('npx', ['vite', 'build', '--logLevel', 'error'], {
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'production' },
  });
  if (r.status !== 0) throw new Error('vite build failed');
}

async function waitForUrl(url, timeoutMs) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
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

// Starts `vite preview` on `port` and resolves to { url, stop }.
export async function startPreview(port = 4310) {
  const child = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], {
    stdio: 'ignore',
    env: { ...process.env, NODE_ENV: 'production' },
    detached: false,
  });
  const url = `http://localhost:${port}${BASE_PATH}`;
  await waitForUrl(url, 30_000);
  return {
    url,
    stop: () => {
      child.kill('SIGTERM');
    },
  };
}
