import { createServer } from 'node:net';
import { describe, expect, it } from 'vitest';
import {
  cpuSeconds,
  crawlFaults,
  DEFAULT_PORT,
  frameStats,
  judge,
  LIMITS,
  parseNoGpuArgs,
  percentile,
  portTaken,
  sceneProblems,
} from '../scripts/play/lib/noGpu.mjs';

const good = {
  renderer: 'Canvas',
  crawlErrors: [],
  sceneErrors: [],
  sceneProblems: [],
  fps: 58.4,
};

describe('no-GPU check limits', () => {
  it('asks for 30 fps over 20 s', () => {
    expect(LIMITS).toEqual({ minFps: 30, durationMs: 20_000, minEnemies: 8 });
  });
});

describe('no-GPU check arguments', () => {
  it('has defaults and reads the options', () => {
    expect(parseNoGpuArgs([])).toEqual({ compare: false, build: true, port: DEFAULT_PORT });
    expect(parseNoGpuArgs(['--compare', '--no-build', '--port', '4400'])).toEqual({
      compare: true,
      build: false,
      port: 4400,
    });
  });

  it('refuses unknown arguments, including ones that would lower the bar', () => {
    for (const arg of ['--min-fps', '--renderer', '--duration', 'compare']) {
      expect(() => parseNoGpuArgs([arg]), arg).toThrow(/unknown argument/);
    }
  });

  it('refuses a bad port', () => {
    for (const port of [['--port'], ['--port', 'x'], ['--port', '0'], ['--port', '70000']]) {
      expect(() => parseNoGpuArgs(port), port.join(' ')).toThrow(/--port/);
    }
  });
});

describe('port check', () => {
  it('sees a listening server and a free port', async () => {
    const server = createServer();
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const { port } = server.address();
    expect(await portTaken(port)).toBe(true);
    await new Promise((r) => server.close(r));
    expect(await portTaken(port)).toBe(false);
  });
});

describe('frame numbers', () => {
  it('gives game steps per second and the p95 frame time', () => {
    const frameMs = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(frameStats({ steps: 900, elapsedMs: 20_000, frameMs })).toEqual({ fps: 45, p95Ms: 96 });
  });

  it('gives 0 fps and no p95 for an empty window', () => {
    expect(frameStats({ steps: 0, elapsedMs: 0, frameMs: [] })).toEqual({ fps: 0, p95Ms: null });
  });

  it('takes a percentile of unsorted values without changing them', () => {
    const values = [30, 10, 20];
    expect(percentile(values, 0.95)).toBe(30);
    expect(percentile(values, 0)).toBe(10);
    expect(values).toEqual([30, 10, 20]);
  });

  it('adds the CPU time used by every browser process', () => {
    const before = [
      { id: 1, cpuTime: 2 },
      { id: 2, cpuTime: 5 },
    ];
    const after = [
      { id: 1, cpuTime: 3 },
      { id: 2, cpuTime: 9 },
      { id: 3, cpuTime: 0.5 },
    ];
    expect(cpuSeconds(before, after)).toBe(5.5);
    expect(cpuSeconds(null, after)).toBe(null);
    expect(cpuSeconds(before, null)).toBe(null);
  });
});

describe('measured scene', () => {
  const sample = { inGame: true, paused: false, gameOver: false, bossWave: false, enemies: 12 };
  const samples = (n, over = {}) => [
    ...Array.from({ length: n - 1 }, () => sample),
    { ...sample, ...over },
  ];

  it('accepts a running wave with enemies for the whole window', () => {
    expect(sceneProblems(samples(40), 20_010)).toEqual([]);
  });

  it.each([
    ['no running GameScene', { inGame: false }],
    ['game paused', { paused: true }],
    ['player dead', { gameOver: true }],
    ['boss wave', { bossWave: true }],
    ['fewer than 8 enemies', { enemies: 7 }],
  ])('rejects a window with %s in one sample', (what, over) => {
    expect(sceneProblems(samples(40, over), 20_010)).toEqual([`${what} in 1 of 40 samples`]);
  });

  it('rejects a short or barely sampled window', () => {
    expect(sceneProblems(samples(5), 3000)).toEqual([
      'window lasted 3000 ms, needs 20000 ms',
      'only 5 scene samples, needs 20',
    ]);
    expect(sceneProblems(samples(40), undefined)).toHaveLength(1);
  });
});

describe('crawl findings', () => {
  it('counts missing art and absent screens, not text layout', () => {
    const issues = [
      { state: 'menu', kind: 'overlap', a: 'A', b: 'B' },
      { state: 'menu', kind: 'offCanvas', a: 'A' },
      { state: 'menu', kind: 'underButton', a: 'A', b: 'B' },
      { state: 'loadout', kind: 'missingTexture', a: 'Image', b: 'gun' },
      { state: 'game-paused', kind: 'anomaly', a: 'pause overlay not shown' },
    ];
    expect(crawlFaults(issues)).toEqual([
      'loadout: missingTexture Image gun',
      'game-paused: anomaly pause overlay not shown',
    ]);
  });
});

describe('verdict', () => {
  it('passes a Canvas run with no errors at 30 fps or more', () => {
    expect(judge(good)).toEqual({ ok: true, failures: [] });
    expect(judge({ ...good, fps: 30 }).ok).toBe(true);
  });

  it.each([
    ['WebGL', { renderer: 'WebGL' }, 'renderer: the game chose WebGL, needs Canvas'],
    ['no renderer', { renderer: null }, 'renderer: the game chose nothing readable, needs Canvas'],
    ['a crawl error', { crawlErrors: ['boom'] }, 'crawl: 1 errors, needs 0: boom'],
    ['no crawl', { crawlErrors: undefined }, 'crawl: did not run'],
    ['a scene error', { sceneErrors: ['bad'] }, 'measured scene: 1 errors, needs 0: bad'],
    ['unread scene errors', { sceneErrors: undefined }, 'measured scene: errors not read'],
    ['a bad scene', { sceneProblems: ['game paused'] }, 'scene: game paused'],
    ['no scene', { sceneProblems: undefined }, 'scene: not measured'],
    ['slow frames', { fps: 29.94 }, 'fps: average 29.9, needs at least 30'],
    ['no fps', { fps: Number.NaN }, 'fps: average none, needs at least 30'],
  ])('fails on %s and says why', (_name, over, message) => {
    expect(judge({ ...good, ...over })).toEqual({ ok: false, failures: [message] });
  });

  it('lists every failed condition, with one line for at most five errors', () => {
    const errors = ['a\n    at stack', 'b', 'c', 'd', 'e', 'f'];
    const { failures } = judge({ ...good, renderer: 'WebGL', crawlErrors: errors, fps: 4 });
    expect(failures).toEqual([
      'renderer: the game chose WebGL, needs Canvas',
      'crawl: 6 errors, needs 0: a | b | c | d | e',
      'fps: average 4.0, needs at least 30',
    ]);
  });
});
