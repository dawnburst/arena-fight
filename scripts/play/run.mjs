#!/usr/bin/env node
// Play harness CLI (docs/autodev/DESIGN.md §5.3).
//
//   npm run play -- --bot fighter --seeds 1-5 --loadouts "pistol;spread+stride" \
//                   --viewports desktop --renderer headless --max-wave 20 --workers 4 --crawl
//
// Writes play-reports/<timestamp>/{report.json,summary.md,shots/}.

import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { chromiumLaunchOptions } from '../lib/browserLaunch.mjs';
import { parseArgs, parseSeeds } from './lib/args.mjs';
import { crawl } from './lib/crawler.mjs';
import { aggregate, findAnomalies, summaryMarkdown, zeroShotWarning } from './lib/report.mjs';
import { buildGame, startPreview } from './lib/server.mjs';
import { runSession } from './lib/session.mjs';

async function pool(items, workers, fn) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(workers, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await fn(items[i], i);
      }
    }),
  );
  return results;
}

function gitCommit() {
  try {
    return execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    return 'unknown';
  }
}

export async function runPlay(o, { log = console.log } = {}) {
  const wall0 = Date.now();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outDir = resolve(o.out || join('play-reports', stamp));
  const shotsDir = join(outDir, 'shots');
  mkdirSync(outDir, { recursive: true });

  if (o.build) {
    log('building…');
    buildGame();
  }
  const server = await startPreview(o.port);
  const browser = await chromium.launch(chromiumLaunchOptions());
  try {
    const plan = [];
    if (!o.crawlOnly) {
      for (const viewport of o.viewports.split(',')) {
        for (const loadout of o.loadouts.split(';')) {
          for (const seed of parseSeeds(o.seeds)) {
            plan.push({
              seed,
              bot: o.bot,
              loadout,
              viewport,
              renderer: o.renderer,
              startWave: o.startWave,
              maxWave: o.maxWave,
              maxGameMs: o.maxMinutes * 60_000,
              shotsDir: o.shots ? shotsDir : null,
              immortal: o.immortal,
            });
          }
        }
      }
    }
    log(`running ${plan.length} sessions on ${o.workers} workers…`);
    const sessions = await pool(plan, o.workers, async (p, i) => {
      const r = await runSession(browser, server.url, p);
      log(
        `  [${i + 1}/${plan.length}] ${r.label}: wave ${r.waveReached}, ${r.endReason}${r.deathCause ? ` (${r.deathCause})` : ''}, ${Math.round(r.wallMs / 1000)}s`,
      );
      return r;
    });

    const crawls = [];
    if (o.crawl) {
      for (const viewport of o.viewports.split(',')) {
        log(`crawling UI (${viewport})…`);
        crawls.push(await crawl(browser, server.url, { viewport, shotsDir }));
      }
    }

    const report = {
      generatedAt: new Date().toISOString(),
      commit: gitCommit(),
      options: o,
      wallMs: Date.now() - wall0,
      sessions,
      crawls,
      groups: aggregate(sessions),
      anomalies: findAnomalies(sessions, crawls),
    };
    writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
    writeFileSync(join(outDir, 'summary.md'), summaryMarkdown(report));
    if (o.shots && !sessions.some((x) => x.shots.length) && !crawls.some((x) => x.shots.length)) {
      log(zeroShotWarning());
    }
    log(`report: ${join(outDir, 'summary.md')}`);
    return { report, outDir };
  } finally {
    await browser.close();
    server.stop();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`play: ${err.message}`);
    process.exit(1);
  }
  runPlay(options).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
