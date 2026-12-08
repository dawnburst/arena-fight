import { defineConfig } from 'vite';

// Node 25+ exposes an experimental global `localStorage` that is undefined
// without `--localstorage-file` and shadows happy-dom's storage in unit tests.
// Turn it off in the test workers on those Node versions only (older Node
// rejects the flag).
const nodeMajor = Number(process.versions.node.split('.')[0]);
const testExecArgv = nodeMajor >= 25 ? ['--no-experimental-webstorage'] : [];

export default defineConfig({
  base: process.env.NODE_ENV === 'production' ? '/arena-fight/' : '/',
  server: {
    port: 5173,
    open: true,
    host: true,
  },
  // `preview.open` defaults to `server.open`. Preview is started by the play
  // harness and the e2e web server, often many times per loop wake, and each
  // start would open a real browser tab that nothing closes.
  preview: {
    open: false,
  },
  test: {
    environment: 'happy-dom',
    globals: true,
    execArgv: testExecArgv,
    // Vitest owns unit tests under test/. The Playwright E2E specs live in e2e/
    // and must not be picked up here (they import @playwright/test).
    include: ['test/**/*.{test,spec}.js'],
    setupFiles: [],
    reporters: process.env.GITHUB_ACTIONS ? ['default', 'github-actions', 'junit'] : ['default'],
    outputFile: {
      junit: './junit.xml',
    },
    coverage: {
      reporter: ['text', 'json', 'json-summary', 'html'],
      thresholds: {
        lines: 80,
        branches: 60,
        functions: 80,
        statements: 80,
      },
      exclude: [
        'dist/**',
        'node_modules/**',
        'src/main.js', // Entry point usually excluded from unit tests
        'src/scenes/**', // Scenes are hard to cover 100% with unit tests
        'src/input/touchControls.js', // Phaser/DOM input rendering; needs a real device
        'src/input/orientationLock.js', // DOM overlay + game-loop control; needs a browser
        'src/viewport.js', // Phaser scale-manager / fullscreen / DOM resize; needs a browser
        'scripts/play/lib/runtime.js', // Injected into the game page; exercised by `npm run play:smoke`
        'scripts/play/lib/session.mjs', // Drives Playwright pages; exercised by `npm run play:smoke`
        'scripts/play/lib/server.mjs', // Spawns Vite build/preview processes
        'scripts/play/lib/crawler.mjs', // Drives Playwright pages; pure checks live in issues.mjs
        'scripts/play/lib/sprites.mjs', // Drives Playwright pages; exercised by the crawl
        '**/*.test.js',
      ],
    },
  },
});
