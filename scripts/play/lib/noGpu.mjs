// Pure parts of the no-GPU performance check (scripts/play/noGpuCheck.mjs):
// limits, arguments, fps numbers and the pass/fail decision. Free of Playwright
// imports so it can be unit tested.

import { connect } from 'node:net';

export const LIMITS = Object.freeze({
  minFps: 30, // average game steps per second over the window
  durationMs: 20_000,
  minEnemies: 8, // in every sample; the check tops the wave up to 10
});

export const DEFAULT_PORT = 4314;

export function parseNoGpuArgs(argv) {
  const o = { compare: false, build: true, port: DEFAULT_PORT };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--compare') o.compare = true;
    else if (a === '--no-build') o.build = false;
    else if (a === '--port') {
      o.port = Number(argv[++i]);
      if (!Number.isInteger(o.port) || o.port < 1 || o.port > 65535) {
        throw new Error(`--port needs a number from 1 to 65535, got "${argv[i] ?? ''}"`);
      }
    } else throw new Error(`unknown argument: ${a} (valid: --compare, --no-build, --port <n>)`);
  }
  return o;
}

// `vite preview` listens on `localhost`, which may be either address family.
// Without this check a server already there would answer the harness instead.
export async function portTaken(port, hosts = ['127.0.0.1', '::1']) {
  const answers = (host) =>
    new Promise((resolve) => {
      const socket = connect({ port, host });
      const done = (taken) => {
        socket.destroy();
        resolve(taken);
      };
      socket.setTimeout(1000, () => done(true));
      socket.once('connect', () => done(true));
      socket.once('error', () => done(false));
    });
  return (await Promise.all(hosts.map(answers))).some(Boolean);
}

export function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
}

// `steps` is the number of game steps drawn in `elapsedMs`; `frameMs` the times
// between them.
export function frameStats({ steps, elapsedMs, frameMs }) {
  return {
    fps: elapsedMs > 0 ? (steps * 1000) / elapsedMs : 0,
    p95Ms: percentile(frameMs, 0.95),
  };
}

// CPU seconds used between two CDP `SystemInfo.getProcessInfo` readings. A
// process that started in between counts in full.
export function cpuSeconds(before, after) {
  if (!before || !after) return null;
  const start = new Map(before.map((p) => [p.id, p.cpuTime]));
  return after.reduce((sum, p) => sum + p.cpuTime - (start.get(p.id) ?? 0), 0);
}

// Why the measured window does not count as a normal scene; empty when it does.
// Each sample is { inGame, paused, gameOver, bossWave, enemies }.
export function sceneProblems(samples, elapsedMs, { durationMs, minEnemies } = LIMITS) {
  const problems = [];
  if (!(elapsedMs >= durationMs)) {
    problems.push(`window lasted ${Math.round(elapsedMs || 0)} ms, needs ${durationMs} ms`);
  }
  // At least one sample a second, or the window was not really watched.
  const wanted = Math.floor(durationMs / 1000);
  if (samples.length < wanted) {
    problems.push(`only ${samples.length} scene samples, needs ${wanted}`);
  }
  const count = (test, what) => {
    const n = samples.filter(test).length;
    if (n) problems.push(`${what} in ${n} of ${samples.length} samples`);
  };
  count((s) => !s.inGame, 'no running GameScene');
  count((s) => s.inGame && s.paused, 'game paused');
  count((s) => s.inGame && s.gameOver, 'player dead');
  count((s) => s.inGame && s.bossWave, 'boss wave');
  count((s) => s.inGame && !(s.enemies >= minEnemies), `fewer than ${minEnemies} enemies`);
  return problems;
}

// Crawl findings other than text layout (which play:smoke judges against its
// baseline): missing art, or a screen that did not appear.
const LAYOUT_KINDS = ['offCanvas', 'overlap', 'underButton'];
export function crawlFaults(issues) {
  return issues
    .filter((i) => !LAYOUT_KINDS.includes(i.kind))
    .map((i) => `${i.state}: ${[i.kind, i.a, i.b].filter(Boolean).join(' ')}`);
}

// The first line of the first few errors; report.json keeps them whole.
const list = (errors) =>
  errors
    .slice(0, 5)
    .map((e) => String(e).split('\n')[0])
    .join(' | ');

// The verdict. Anything missing counts as a failure.
export function judge(
  { renderer, crawlErrors, sceneErrors, sceneProblems: problems, fps },
  limits = LIMITS,
) {
  const failures = [];
  if (renderer !== 'Canvas') {
    failures.push(`renderer: the game chose ${renderer ?? 'nothing readable'}, needs Canvas`);
  }
  if (!crawlErrors) failures.push('crawl: did not run');
  else if (crawlErrors.length) {
    failures.push(`crawl: ${crawlErrors.length} errors, needs 0: ${list(crawlErrors)}`);
  }
  if (!sceneErrors) failures.push('measured scene: errors not read');
  else if (sceneErrors.length) {
    failures.push(`measured scene: ${sceneErrors.length} errors, needs 0: ${list(sceneErrors)}`);
  }
  if (!problems) failures.push('scene: not measured');
  else if (problems.length) failures.push(`scene: ${problems.join('; ')}`);
  if (!(fps >= limits.minFps)) {
    const value = Number.isFinite(fps) ? fps.toFixed(1) : 'none';
    failures.push(`fps: average ${value}, needs at least ${limits.minFps}`);
  }
  return { ok: failures.length === 0, failures };
}
