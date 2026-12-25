import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
import {
  createSlowFrameDetector,
  getQualityOverride,
  installQuality,
  isLowQuality,
  normalizeQuality,
  qualityOverride,
  resolveLowQuality,
  setQualitySetting,
} from '../src/quality.js';
import { Save } from '../src/save.js';
import { mulberry32 } from '../src/testing/seededRandom.js';

const KEY = 'arenaFight.save.v1';

// Feeds `seconds` of the repeating frame-time `pattern` (ms) with +/- `jitter`.
function feed(detector, pattern, seconds, jitter = 0, seed = 1) {
  const random = mulberry32(seed);
  let elapsed = 0;
  for (let i = 0; elapsed < seconds * 1000; i++) {
    const ms = pattern[i % pattern.length] + (random() * 2 - 1) * jitter;
    detector.push(ms);
    elapsed += ms;
  }
  return detector.slow;
}

const run = (pattern, jitter, seed) => feed(createSlowFrameDetector(), pattern, 60, jitter, seed);

// Seconds of play until low, or null if 60 s stay high.
function secondsToLow(pattern, jitter = 0, seed = 1) {
  const detector = createSlowFrameDetector();
  const random = mulberry32(seed);
  let elapsed = 0;
  for (let i = 0; elapsed < 60_000; i++) {
    const ms = pattern[i % pattern.length] + (random() * 2 - 1) * jitter;
    elapsed += ms;
    if (detector.push(ms)) return elapsed / 1000;
  }
  return null;
}

const times = (n, ms) => Array(n).fill(ms);
// `stalls` of `ms` in every second, the rest of it at the refresh rate.
function stallsPerSecond(stalls, ms, hz) {
  const frame = 1000 / hz;
  const between = Math.round((1000 - stalls * ms) / frame / stalls);
  return Array(stalls)
    .fill([...times(between, frame), ms])
    .flat();
}
const SEEDS = [1, 2, 3, 4, 5];
const HZ = [60, 120, 144];

beforeEach(() => {
  localStorage.clear();
  Save._clearCache();
});

describe('slow frame detection', () => {
  it.each([
    ['steady 60 fps', [1000 / 60], 3],
    ['steady 120 fps', [1000 / 120], 2],
    ['steady 144 fps', [1000 / 144], 2],
    ['steady 30 fps', [1000 / 30], 5],
    ['steady 25 fps', [40], 5],
    // Vsync patterns on a 60 Hz display: judged stable (mean 40, 30 and 25 fps).
    ['alternating 16.7 / 33.3 ms', [16.7, 33.3], 1],
    ['half 16.7, half 50 ms (30 fps)', [16.7, 50], 1],
    ['every frame on the second refresh, jittery', [33.3], 8],
    ['25 fps as 33.3 / 50 ms', [33.3, 50, 33.3, 50, 33.3], 2],
    // 30 Hz with one frame in ten missing a refresh: still about 27 fps.
    ['30 Hz with missed refreshes', [...times(9, 33.3), 66.7], 1],
  ])('%s stays high', (_name, pattern, jitter) => {
    for (const seed of SEEDS) expect(run(pattern, jitter, seed)).toBe(false);
  });

  // Evenly spaced misses are the easy case; real ones come in clusters.
  it.each([
    [0.05, 600],
    [0.1, 60],
  ])('30 Hz with a share of %f random missed refreshes stays high for %i s', (share, seconds) => {
    for (let seed = 1; seed <= 20; seed++) {
      const random = mulberry32(seed);
      const frames = times(seconds * 30, 0).map(() => (random() < share ? 66.7 : 33.3));
      expect(feed(createSlowFrameDetector(), frames, seconds, 3, seed + 100)).toBe(false);
    }
  });

  it.each(HZ)('garbage-collection hitches of 50 ms each second stay high at %i Hz', (hz) => {
    for (const seed of SEEDS) expect(run(stallsPerSecond(1, 50, hz), 2, seed)).toBe(false);
  });

  it.each(
    HZ.flatMap((hz) => [
      [1, 400, hz],
      [2, 250, hz],
      [3, 100, hz],
    ]),
  )('%i stalls of %i ms every second at %i Hz go low within seconds', (stalls, ms, hz) => {
    for (const seed of SEEDS) {
      const seconds = secondsToLow(stallsPerSecond(stalls, ms, hz), 1, seed);
      expect(seconds).toBeGreaterThan(3);
      expect(seconds).toBeLessThan(7);
    }
  });

  // Windows do not line up with the halves, so every starting point is tried.
  // At 15 fps a frame is as long as one missed refresh at 30 Hz, so only the average
  // counts and it takes longer; below that the stall rule catches it in seconds.
  it.each([
    [12, 10],
    [15, 60],
  ])('a second at %i fps alternating with one at 60 fps goes low within %i s', (fps, limit) => {
    const pattern = [...times(fps, 1000 / fps), ...times(60, 1000 / 60)];
    for (let start = 0; start < pattern.length; start++) {
      const shifted = [...pattern.slice(start), ...pattern.slice(0, start)];
      const seconds = secondsToLow(shifted, 1, start + 1);
      expect(seconds, `start ${start}`).not.toBeNull();
      expect(seconds, `start ${start}`).toBeLessThan(limit);
    }
  });

  it('steady 20 fps goes low within a few seconds, not before', () => {
    const detector = createSlowFrameDetector();
    expect(feed(detector, [50], 3)).toBe(false);
    expect(feed(detector, [50], 2)).toBe(true);
  });

  it('judges the stalls, not only the average', () => {
    const pattern = [...times(9, 1000 / 60), 100];
    const mean = pattern.reduce((a, b) => a + b) / pattern.length;
    expect(1000 / mean).toBeGreaterThan(CFG.quality.detect.minFps);
    expect(run(pattern, 1, 1)).toBe(true);
  });

  it.each([100, 450, 800, 3000])('ignores a single %i ms hitch', (hitch) => {
    const detector = createSlowFrameDetector();
    feed(detector, [16.7], 3);
    detector.push(hitch);
    expect(feed(detector, [16.7], 20)).toBe(false);
  });

  it('ignores frames longer than maxFrameMs (pause or throttled tab)', () => {
    expect(feed(createSlowFrameDetector(), [1000], 60)).toBe(false);
  });

  // One bad window is enough here, so any frame that leaks in shows.
  const strict = (settleMs) =>
    createSlowFrameDetector({ ...CFG.quality.detect, settleMs, badWindows: 1, ofWindows: 1 });

  it('ignores the frames that settle after a break', () => {
    const detector = strict(1000);
    // Loading-like slow frames for the first second of every short stretch.
    for (let i = 0; i < 20; i++) {
      feed(detector, [100], 0.9);
      feed(detector, [16.7], 2);
      detector.interrupt();
    }
    expect(detector.slow).toBe(false);
  });

  it('does not count the gap across a break as a frame', () => {
    const detector = strict(0);
    let time = 0;
    for (let i = 0; i < 600; i++) {
      time += 16.7;
      detector.tick(time);
      if (i % 100 === 99) {
        detector.interrupt();
        time += 400;
      }
    }
    expect(detector.slow).toBe(false);
  });

  it('stays low once chosen, until reset', () => {
    const detector = createSlowFrameDetector();
    feed(detector, [50], 8);
    detector.interrupt();
    expect(feed(detector, [16.7], 60)).toBe(true);
    detector.reset();
    expect(detector.slow).toBe(false);
    expect(feed(detector, [16.7], 30)).toBe(false);
  });
});

describe('quality choice', () => {
  it('reads an unknown value as auto', () => {
    expect(['low', 'high', 'auto', 'ultra', undefined, null, 3].map(normalizeQuality)).toEqual([
      'low',
      'high',
      'auto',
      'auto',
      'auto',
      'auto',
      'auto',
    ]);
  });

  it('takes ?quality= from the URL, with or without e2e', () => {
    expect(qualityOverride('?quality=low')).toBe('low');
    expect(qualityOverride('?e2e=1&quality=HIGH')).toBe('high');
    expect(qualityOverride('?quality=auto')).toBe('auto');
    expect(qualityOverride('?quality=fast')).toBeNull();
    expect(qualityOverride('')).toBeNull();
  });

  it('is low on Canvas or when slow, unless High or Low says otherwise', () => {
    const low = (setting, canvas, slow, override = null) =>
      resolveLowQuality({ override, setting, canvas, slow });
    expect(low('auto', false, false)).toBe(false);
    expect(low('auto', true, false)).toBe(true);
    expect(low('auto', false, true)).toBe(true);
    expect(low('high', true, true)).toBe(false);
    expect(low('low', false, false)).toBe(true);
    expect(low('ultra', true, false)).toBe(true);
    expect(low('low', false, false, 'high')).toBe(false);
    expect(low('high', false, false, 'low')).toBe(true);
    expect(low('low', false, false, 'auto')).toBe(false);
  });
});

describe('save field', () => {
  it('defaults to auto, also for a save from before the field', () => {
    expect(Save.get().settings.quality).toBe('auto');
    const old = JSON.parse(JSON.stringify(Save.get()));
    delete old.settings.quality;
    localStorage.setItem(KEY, JSON.stringify(old));
    Save._clearCache();
    expect(Save.get().settings.quality).toBe('auto');
    expect(Save.get().version).toBe(6);
  });

  it('keeps an unknown value in storage while reading it as auto', () => {
    const save = JSON.parse(JSON.stringify(Save.get()));
    save.settings.quality = 'ultra';
    localStorage.setItem(KEY, JSON.stringify(save));
    Save._clearCache();
    expect(isLowQuality()).toBe(false);
    expect(JSON.parse(localStorage.getItem(KEY)).settings.quality).toBe('ultra');
    Save.addToWallet(1);
    expect(JSON.parse(localStorage.getItem(KEY)).settings.quality).toBe('ultra');
  });

  it('stores the choice', () => {
    Save.setQuality('low');
    expect(JSON.parse(localStorage.getItem(KEY)).settings.quality).toBe('low');
  });
});

describe('installed in a game', () => {
  let game;
  let gs;
  let handlers;
  let time;

  beforeEach(() => {
    handlers = {};
    time = 0;
    gs = { sys: { settings: { status: 5 } }, paused: false, gameOver: false };
    game = {
      renderer: { type: 2 },
      events: { on: (name, fn) => (handlers[name] = fn) },
      scene: { getScene: () => gs },
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
    installQuality({ events: { on: () => {} } }, { search: '', monitor: false });
  });

  // Steps the game loop for `seconds` at `ms` per frame.
  function play(seconds, ms = 50) {
    for (let t = 0; t < seconds * 1000; t += ms) {
      time += ms;
      handlers.step?.(time);
    }
  }

  it('goes low after a slow run', () => {
    installQuality(game, { search: '' });
    expect(isLowQuality()).toBe(false);
    play(8);
    expect(isLowQuality()).toBe(true);
  });

  it.each([
    ['paused', () => (gs.paused = true)],
    ['game over', () => (gs.gameOver = true)],
    ['cheat prompt', () => (gs.cheatPromptActive = true)],
    ['loading', () => (gs.sys.settings.status = 3)],
    ['another scene', () => (gs.sys.settings.status = 8)],
    ['hidden tab', () => vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)],
  ])('does not measure while %s', (_name, stop) => {
    installQuality(game, { search: '' });
    stop();
    play(30);
    expect(isLowQuality()).toBe(false);
  });

  it('starts a fresh window after the page was hidden', () => {
    installQuality(game, { search: '' });
    for (let i = 0; i < 30; i++) {
      play(1.5);
      handlers.hidden();
    }
    expect(isLowQuality()).toBe(false);
  });

  it('with the monitor off never measures, but Canvas is still low', () => {
    installQuality(game, { search: '', monitor: false });
    expect(handlers.step).toBeUndefined();
    expect(isLowQuality()).toBe(false);
    game.renderer.type = 1;
    expect(isLowQuality()).toBe(true);
  });

  it('a changed setting applies at once and starts detection over', () => {
    installQuality(game, { search: '' });
    play(8);
    setQualitySetting('high');
    expect(isLowQuality()).toBe(false);
    setQualitySetting('low');
    expect(isLowQuality()).toBe(true);
    setQualitySetting('auto');
    expect(isLowQuality()).toBe(false);
  });

  it('the URL wins over the setting and is not stored', () => {
    Save.setQuality('low');
    installQuality(game, { search: '?quality=high' });
    expect(getQualityOverride()).toBe('high');
    expect(isLowQuality()).toBe(false);
    expect(Save.get().settings.quality).toBe('low');
  });
});
