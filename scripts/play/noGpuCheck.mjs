#!/usr/bin/env node
// No-GPU performance check (backlog AF-0227, docs/autodev/DESIGN.md §5.9).
//
//   npm run perf:nogpu [-- --compare] [--port 4314] [--no-build]
//
// Forces software rendering (as AF_NO_GPU=1 does) and fails unless the renderer
// the game picks by itself is Canvas, the standard desktop crawl has no page or
// console errors, and an uncapped wave with enemies averages at least
// LIMITS.minFps game steps per second over LIMITS.durationMs. `--compare` also
// measures the GPU (when the machine has one) and High/Low quality (when the
// build has that setting); only the no-GPU default run decides the exit code.

import { mkdirSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { chromiumLaunchOptions } from '../lib/browserLaunch.mjs';
import { crawl } from './lib/crawler.mjs';
import {
  cpuSeconds,
  crawlFaults,
  frameStats,
  judge,
  LIMITS,
  parseNoGpuArgs,
  portTaken,
  sceneProblems,
} from './lib/noGpu.mjs';
import { buildGame, startPreview } from './lib/server.mjs';
import { watchAssetFailures } from './lib/session.mjs';

const SEED = 11;
const WAVE = 5;
const MIN_ENEMIES = 10; // topped up, so the wave never ends during the window
const WARMUP_MS = 4000;
const BOOT_TIMEOUT_MS = 60_000;
const MAX_RUN_MS = 10 * 60_000; // a hung page must not hang an unattended run

let server = null;
let browser = null;

async function cleanup() {
  const open = browser;
  browser = null;
  await open?.close().catch(() => {});
  server?.stop();
  server = null;
}

async function launch(options) {
  await browser?.close();
  // Signals are handled here, so the preview server is stopped too.
  browser = await chromium.launch({
    ...options,
    handleSIGINT: false,
    handleSIGTERM: false,
    handleSIGHUP: false,
  });
  return browser;
}

// Runs in the page: keeps the player alive, moving and shooting, and holds at
// least `minEnemies` enemies on the field.
function driveScene(minEnemies) {
  const control = window.__arena.control;
  let tick = 0;
  let spawned = 0;
  window.__drive = () => {
    const s = window.__arena.state;
    if (!s?.player) return;
    tick += 1;
    control.setPlayerHp(3);
    for (let n = s.enemyCount; n < minEnemies; n++) {
      spawned += 1;
      const x = spawned % 2 ? 40 : s.arena.w - 40;
      control.spawnFoe('Swarmer', x, 80 + ((spawned * 90) % (s.arena.h - 160)));
    }
    const p = s.player;
    let best = null;
    for (const e of s.enemies) {
      const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
      if (!best || d < best.d) best = { d, e };
    }
    const a = tick / 15;
    control.input({
      moveX: Math.cos(a),
      moveY: Math.sin(a),
      fire: true,
      aim: best ? Math.atan2(best.e.y - p.y, best.e.x - p.x) : a,
    });
  };
  setInterval(window.__drive, 100);
}

// Runs in the page: counts the game steps of the next `durationMs` and samples
// the scene meanwhile.
function watchScene(durationMs) {
  return new Promise((done) => {
    const samples = [];
    const frameMs = [];
    const sample = () => {
      const s = window.__arena.state;
      samples.push({
        inGame: !!s && window.__arena.activeSceneKeys.includes('GameScene'),
        paused: !!s?.paused,
        gameOver: !!s?.gameOver,
        bossWave: !!s?.bossWave,
        enemies: s?.enemyCount ?? 0,
      });
    };
    const start = performance.now();
    const firstStep = window.__arena.steps;
    let lastStep = firstStep;
    let lastAt = start;
    const timer = setInterval(sample, 500);
    const frame = () => {
      const now = performance.now();
      const step = window.__arena.steps;
      if (step !== lastStep) {
        frameMs.push((now - lastAt) / (step - lastStep));
        lastStep = step;
        lastAt = now;
      }
      if (now - start < durationMs) return requestAnimationFrame(frame);
      clearInterval(timer);
      sample();
      done({ steps: step - firstStep, elapsedMs: now - start, frameMs, samples });
    };
    requestAnimationFrame(frame);
  });
}

async function processTimes(session) {
  try {
    return (await session.send('SystemInfo.getProcessInfo')).processInfo;
  } catch {
    return null;
  }
}

// One wave in a fresh context of the current browser. No `renderer` or `fps`
// parameter: the game chooses its renderer and runs uncapped.
async function measure(url, { quality = null } = {}) {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } });
  const page = await context.newPage();
  const errors = [];
  let renderer = null;
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
    renderer ??= m.text().match(/Phaser v[\d.]+ \((WebGL|Canvas|Headless) \|/)?.[1] ?? null;
  });
  const assetFailures = watchAssetFailures(page, url);
  const inScene = (key) =>
    page.waitForFunction((k) => window.__arena?.activeSceneKeys.includes(k), key, {
      timeout: BOOT_TIMEOUT_MS,
    });
  try {
    const param = quality ? `&quality=${quality}` : '';
    await page.goto(`${url}?e2e=1&seed=${SEED}${param}`);
    await inScene('IntroScene');
    await page.locator('#game canvas').click();
    await inScene('MainMenuScene');
    await page.evaluate((wave) => window.__arena.control.startRun({ startWave: wave }), WAVE);
    await inScene('GameScene');
    await page.evaluate(driveScene, MIN_ENEMIES);
    await page.waitForTimeout(WARMUP_MS);

    const session = await browser.newBrowserCDPSession();
    const load = loadavg()[0];
    const before = await processTimes(session);
    const watched = await page.evaluate(watchScene, LIMITS.durationMs);
    const after = await processTimes(session);
    const info = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return {
        hasQuality: typeof window.__arena.quality === 'function',
        low: window.__arena.quality?.().low ?? null,
        webgl: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null,
        errors: window.__arena.errors.map((e) => e.msg),
      };
    });
    const enemies = watched.samples.map((s) => s.enemies);
    return {
      renderer,
      ...frameStats(watched),
      elapsedMs: watched.elapsedMs,
      problems: sceneProblems(watched.samples, watched.elapsedMs),
      enemies: [Math.min(...enemies), Math.max(...enemies)],
      cpuS: cpuSeconds(before, after),
      load,
      hasQuality: info.hasQuality,
      low: info.low,
      webgl: info.webgl,
      errors: [...new Set([...errors, ...info.errors, ...assetFailures])],
    };
  } finally {
    await context.close();
  }
}

const num = (v, unit = '') => (Number.isFinite(v) ? `${v.toFixed(1)}${unit}` : 'n/a');

function describe(name, r) {
  const quality = r.low === null ? '' : `, ${r.low ? 'low' : 'high'} quality`;
  const bad = r.problems.length ? ` [not a valid window: ${r.problems.join('; ')}]` : '';
  const errors = r.errors.length ? ` [${r.errors.length} errors]` : '';
  return (
    `${name}: ${r.renderer}${quality}, ${num(r.fps)} fps, p95 frame ${num(r.p95Ms, ' ms')}, ` +
    `CPU ${num(r.cpuS, ' s')} in ${num(r.elapsedMs / 1000, ' s')}, ` +
    `enemies ${r.enemies.join('-')}, load ${num(r.load)}${bad}${errors}`
  );
}

async function compare(url, gpu, hasQuality) {
  const rows = [];
  // A row that cannot be measured is reported and leaves the verdict alone.
  const attempt = async (name, work) => {
    try {
      await work();
    } catch (err) {
      const error = String(err.message || err);
      console.log(`${name}: not measured: ${error.split('\n')[0]}`);
      rows.push({ name, error });
    }
  };
  const run = (name, quality) =>
    attempt(name, async () => {
      const r = await measure(url, { quality });
      console.log(describe(name, r));
      if (r.renderer === 'WebGL') console.log(`  WebGL: ${r.webgl}`);
      rows.push({ name, ...r });
    });
  const qualities = hasQuality ? ['high', 'low'] : [];
  if (!hasQuality) console.log('High/Low quality: not available in this build');
  for (const q of qualities) await run(`no-GPU ${q}`, q);
  if (!gpu.args) console.log('GPU: not available on this machine');
  else {
    await attempt('GPU', async () => {
      await launch(gpu);
      await run('GPU default', null);
      for (const q of qualities) await run(`GPU ${q}`, q);
    });
  }
  return rows;
}

async function main(o) {
  if (await portTaken(o.port)) {
    throw new Error(`port ${o.port} is taken; stop what listens there or pass --port <n>`);
  }
  const software = chromiumLaunchOptions({ env: { ...process.env, AF_NO_GPU: '1' } });
  const gpu = chromiumLaunchOptions({ env: {} });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outDir = resolve(join('play-reports', `nogpu-${stamp}`));
  mkdirSync(outDir, { recursive: true });

  if (o.build) buildGame();
  server = await startPreview(o.port);
  await launch(software);

  // Measured first, while nothing else has heated the machine.
  const gate = await measure(server.url);
  console.log(describe('no-GPU default', gate));
  console.log(`  software WebGL (unused by the game): ${gate.webgl}`);

  const crawled = await crawl(browser, server.url, {
    viewport: 'desktop',
    shotsDir: join(outDir, 'shots'),
  });
  const crawlErrors = [...crawled.errors, ...crawlFaults(crawled.issues)];
  const notes = crawled.issues.length - crawlFaults(crawled.issues).length;
  console.log(
    `crawl: ${crawled.visited.length} states, ${crawlErrors.length} errors, ` +
      `${notes} layout notes (not judged here)`,
  );

  const rows = o.compare ? await compare(server.url, gpu, gate.hasQuality) : [];

  const verdict = judge({
    renderer: gate.renderer,
    crawlErrors,
    sceneErrors: gate.errors,
    sceneProblems: gate.problems,
    fps: gate.fps,
  });
  writeFileSync(
    join(outDir, 'report.json'),
    JSON.stringify({ limits: LIMITS, verdict, gate, compare: rows, crawl: crawled }, null, 2),
  );
  console.log(
    verdict.ok
      ? `PASS no-GPU check: Canvas, 0 errors, ${num(gate.fps)} fps (needs ${LIMITS.minFps})`
      : `FAIL no-GPU check\n- ${verdict.failures.join('\n- ')}`,
  );
  console.log(`report: ${join(outDir, 'report.json')}`);
  return verdict.ok;
}

let options;
try {
  options = parseNoGpuArgs(process.argv.slice(2));
} catch (err) {
  console.error(`perf:nogpu: ${err.message}`);
  process.exit(1);
}
let interrupted = false;
for (const [signal, code] of [
  ['SIGINT', 130],
  ['SIGTERM', 143],
  ['SIGHUP', 129],
]) {
  process.once(signal, () => {
    interrupted = true;
    cleanup().finally(() => process.exit(code));
  });
}
const watchdog = setTimeout(() => {
  console.error(`FAIL no-GPU check: still running after ${MAX_RUN_MS / 60_000} minutes`);
  setTimeout(() => process.exit(1), 5000); // closing a hung browser may hang too
  cleanup().finally(() => process.exit(1));
}, MAX_RUN_MS);
watchdog.unref();
let ok = false;
try {
  ok = await main(options);
} catch (err) {
  if (!interrupted) console.error(`FAIL no-GPU check: ${err.message || err}`);
}
// On a signal the handler above exits once the cleanup is done.
if (!interrupted) {
  await cleanup();
  process.exit(ok ? 0 : 1);
}
