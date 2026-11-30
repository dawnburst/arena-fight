#!/usr/bin/env node
// Smoke gate for autodev PRs (docs/autodev/DESIGN.md §5.6).
//
//   npm run play:smoke                     # run + compare to baselines/smoke.json (exit 1 on failure)
//   npm run play:smoke -- --update-baseline  # run + rewrite the baseline
//
// Fixed suite: fighter bot, seeds 1–3, pistol, desktop, headless, up to wave 8,
// plus the UI crawl on desktop and mobile.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { baselineFrom, compareToBaseline, summaryMarkdown } from './lib/report.mjs';
import { runPlay } from './run.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const BASELINE = join(here, 'baselines', 'smoke.json');

export const SMOKE_OPTIONS = {
  bot: 'fighter',
  seeds: '1-3',
  loadouts: 'pistol',
  viewports: 'desktop,mobile',
  renderer: 'headless',
  startWave: 1,
  maxWave: 8,
  maxMinutes: 8,
  workers: 3,
  crawl: true,
  crawlOnly: false,
  shots: false,
  build: true,
  out: null,
  port: 4311,
};

const args = process.argv.slice(2);
const update = args.includes('--update-baseline');
const opts = { ...SMOKE_OPTIONS, build: !args.includes('--no-build') };
// Gameplay sessions run on desktop only; the crawl covers both viewports.
const { report, outDir } = await runPlay({ ...opts, viewports: 'desktop', crawl: false });
const crawlRun = await runPlay({
  ...opts,
  build: false,
  crawlOnly: true,
  out: join(outDir, 'crawl'),
});
report.crawls = crawlRun.report.crawls;

if (update) {
  writeFileSync(BASELINE, `${JSON.stringify(baselineFrom(report), null, 2)}\n`);
  console.log(`baseline updated: ${BASELINE}`);
  process.exit(0);
}

let baseline;
try {
  baseline = JSON.parse(readFileSync(BASELINE, 'utf8'));
} catch {
  console.error(`no baseline at ${BASELINE}; run with --update-baseline first`);
  process.exit(1);
}
const comparison = compareToBaseline(report, baseline);
writeFileSync(join(outDir, 'summary.md'), summaryMarkdown(report, comparison));
console.log(comparison.ok ? 'SMOKE PASS' : `SMOKE FAIL\n- ${comparison.failures.join('\n- ')}`);
console.log(`summary: ${join(outDir, 'summary.md')}`);
process.exit(comparison.ok ? 0 : 1);
