// CLI argument parsing for the play harness (kept free of Playwright imports
// so it can be unit-tested).

import { cpus } from 'node:os';

export function parseSeeds(spec) {
  const out = [];
  for (const part of String(spec).split(',')) {
    const [a, b] = part.split('-').map((n) => Number.parseInt(n, 10));
    if (Number.isFinite(b)) for (let i = a; i <= b; i++) out.push(i);
    else if (Number.isFinite(a)) out.push(a);
  }
  return out;
}

export function parseArgs(argv) {
  const o = {
    bot: 'fighter',
    seeds: '1-3',
    loadouts: 'pistol',
    viewports: 'desktop',
    renderer: 'headless',
    startWave: 1,
    maxWave: 20,
    maxMinutes: 15,
    workers: Math.max(1, Math.min(6, Math.floor(cpus().length / 2))),
    crawl: false,
    crawlOnly: false,
    shots: false,
    build: true,
    out: null,
    port: 4310,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    switch (a) {
      case '--bot':
        o.bot = next();
        break;
      case '--seeds':
        o.seeds = next();
        break;
      case '--loadouts':
        o.loadouts = next();
        break;
      case '--viewports':
        o.viewports = next();
        break;
      case '--renderer':
        o.renderer = next();
        break;
      case '--start-wave':
        o.startWave = Number(next());
        break;
      case '--max-wave':
        o.maxWave = Number(next());
        break;
      case '--max-minutes':
        o.maxMinutes = Number(next());
        break;
      case '--workers':
        o.workers = Number(next());
        break;
      case '--crawl':
        o.crawl = true;
        break;
      case '--crawl-only':
        o.crawl = true;
        o.crawlOnly = true;
        break;
      case '--shots':
        o.shots = true;
        o.renderer = 'rendered';
        break;
      case '--no-build':
        o.build = false;
        break;
      case '--out':
        o.out = next();
        break;
      case '--port':
        o.port = Number(next());
        break;
      default:
        throw new Error(`unknown argument: ${a}`);
    }
  }
  return o;
}
